import crypto from 'node:crypto';
import { Router } from 'express';
import config from '../config.js';
import { Appointment, APPOINTMENT_STATUS } from '../models/Appointment.js';
import { Property } from '../models/Property.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { z, objectId, emailSchema, phoneSchema, idempotencyKeyOf } from '../validation.js';
import { bookingLimiter } from '../middleware/rateLimiters.js';
import { HttpError, badRequest, conflict, forbidden, notFound } from '../lib/httpError.js';
import { queueMail } from '../lib/mailer.js';
import { bookingReceivedEmail, ownerNewRequestEmail, statusChangedEmail, ownerCancelledEmail } from '../lib/emails.js';

const router = Router();

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const MAX_ACTIVE_PER_EMAIL = 10;
/** Guests are unverified: cap requests per address per day, so nobody can flood someone's inbox. */
const MAX_PER_EMAIL_PER_DAY = 5;
const IST_OFFSET_MIN = 330;

/** Viewings: from 1 hour ahead up to 60 days ahead, 9:00 to 19:00 India time, on the half hour. */
export function checkSlot(date, now = new Date()) {
  if (Number.isNaN(date.getTime())) return 'Choose a valid date and time.';
  if (date.getTime() < now.getTime() + 60 * 60_000) return 'Pick a time at least 1 hour from now.';
  if (date.getTime() > now.getTime() + 60 * 24 * 60 * 60_000) return 'Viewings can be booked up to 60 days ahead.';
  const ist = new Date(date.getTime() + IST_OFFSET_MIN * 60_000);
  const minutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  if (minutes < 9 * 60 || minutes > 19 * 60) return 'Viewings run between 9:00 AM and 7:00 PM (IST).';
  if (ist.getUTCMinutes() % 30 !== 0 || ist.getUTCSeconds() !== 0) return 'Pick a time on the hour or half hour.';
  return null;
}

const scheduledAt = z.coerce.date('Choose a valid date and time.').superRefine((d, ctx) => {
  const problem = checkSlot(d);
  if (problem) ctx.addIssue({ code: 'custom', message: problem });
});

const common = {
  propertyId: objectId,
  scheduledAt,
  phone: phoneSchema.optional().default(''),
  message: z.string().trim().max(1000).optional().default(''),
};
const guestBody = z.object({ ...common, name: z.string().trim().min(2, 'Enter your name.').max(80), email: emailSchema });
const userBody = z.object(common);

/** "rahul.verma@gmail.com" -> "ra•••@gmail.com", "9876543210" -> "98••••••10". */
const maskEmail = (e = '') => e.replace(/^(.{0,2})[^@]*(@.*)$/, '$1•••$2');
const maskPhone = (p = '') => (p ? p.replace(/^(\+?\d{2})\d+(\d{2})$/, '$1••••••$2') : '');

export function serializeAppointment(a, { includeContact = true, maskContact = false } = {}) {
  const p = a.property && typeof a.property === 'object' && a.property.title ? a.property : null;
  const snap = a.propertySnapshot || {};
  return {
    id: a._id.toString(),
    property: {
      id: (p ? p._id : a.property)?.toString() ?? null,
      slug: p?.slug ?? snap.slug,
      title: p?.title ?? snap.title,
      city: p?.location?.city ?? snap.city,
      locality: p?.location?.locality ?? snap.locality,
      image: p ? (p.images?.[0]?.url ?? null) : null, // a removed listing's photos are deleted too
      price: p?.price ?? null,
      removed: !p,
    },
    name: a.name,
    ...(includeContact ? (maskContact ? { email: maskEmail(a.email), phone: maskPhone(a.phone), contactHidden: true } : { email: a.email, phone: a.phone }) : {}),
    message: a.message,
    scheduledAt: a.scheduledAt,
    status: a.status,
    isGuest: a.isGuest,
    cancelledBy: a.cancelledBy,
    cancelReason: a.cancelReason,
    createdAt: a.createdAt,
  };
}

/**
 * The first response (which carried the guest's cancel token) may never have reached the browser:
 * that is exactly when a retry replays. Issue a fresh token so "Manage this booking" still works.
 */
async function reissueCancelToken(appt) {
  if (!appt.isGuest || appt.status === 'cancelled') return {};
  const cancelToken = crypto.randomBytes(24).toString('base64url');
  await Appointment.updateOne({ _id: appt._id }, { $set: { cancelTokenHash: sha256(cancelToken) } });
  return { cancelToken };
}

async function createAppointment(req, res, { name, email, phone, message, user }) {
  const { propertyId } = req.body;
  const idempotencyKey = idempotencyKeyOf(req);

  // Double-click / network retry: hand back the booking we already made for this key.
  if (idempotencyKey) {
    const prior = await Appointment.findOne({ idempotencyKey }).populate('property', 'title slug location images price');
    if (prior) {
      if (prior.email !== email || prior.property?._id?.toString() !== propertyId) throw conflict('This request key was already used.');
      return res.status(200).json({ appointment: serializeAppointment(prior), replayed: true, ...(await reissueCancelToken(prior)) });
    }
  }

  const property = await Property.findById(propertyId).lean();
  if (!property) throw notFound('This property does not exist or has been removed.');
  if (property.status !== 'available') throw badRequest('This property is no longer available for viewings.');
  const owner = await User.findById(property.owner).lean();
  if (!owner) throw notFound('This property does not exist or has been removed.');
  if ((user && owner._id.equals(user._id)) || owner.email === email) throw badRequest("You can't book a viewing of your own listing.");

  const [active, today] = await Promise.all([
    Appointment.countDocuments({ email, active: true, scheduledAt: { $gt: new Date() } }),
    Appointment.countDocuments({ email, createdAt: { $gt: new Date(Date.now() - 24 * 3600_000) } }),
  ]);
  if (active >= MAX_ACTIVE_PER_EMAIL) throw new HttpError(429, `You already have ${MAX_ACTIVE_PER_EMAIL} upcoming viewings. Cancel one before booking another.`);
  if (today >= MAX_PER_EMAIL_PER_DAY) throw new HttpError(429, `This email address has made ${MAX_PER_EMAIL_PER_DAY} viewing requests in the last 24 hours. Please try again tomorrow.`);

  const cancelToken = user ? null : crypto.randomBytes(24).toString('base64url');
  const appt = new Appointment({
    property: property._id,
    owner: owner._id,
    user: user?._id ?? null,
    isGuest: !user,
    name,
    email,
    phone,
    message,
    scheduledAt: req.body.scheduledAt,
    cancelTokenHash: cancelToken ? sha256(cancelToken) : undefined,
    propertySnapshot: { title: property.title, city: property.location.city, locality: property.location.locality, image: property.images?.[0]?.url, slug: property.slug },
    idempotencyKey,
  });
  try {
    await appt.save();
  } catch (err) {
    if (err.code === 11000) {
      if (idempotencyKey && err.keyPattern?.idempotencyKey) {
        const prior = await Appointment.findOne({ idempotencyKey }).populate('property', 'title slug location images price');
        if (prior && prior.email === email) return res.status(200).json({ appointment: serializeAppointment(prior), replayed: true, ...(await reissueCancelToken(prior)) });
      }
      throw conflict('You already have a viewing booked for this property at that time.');
    }
    throw err;
  }

  // The owner may have deleted the listing between our check and the insert: undo instead of
  // leaving a pending visit on a listing that no longer exists.
  if (!(await Property.exists({ _id: property._id }))) {
    await Appointment.deleteOne({ _id: appt._id });
    throw notFound('This property was just removed by its owner.');
  }

  const cancelLink = cancelToken ? `${config.siteUrl}/appointments/${appt._id}/cancel?token=${cancelToken}` : null;
  queueMail(bookingReceivedEmail(appt, property, cancelLink));
  queueMail(ownerNewRequestEmail(owner, appt, property));

  appt.property = property;
  res.status(201).json({ appointment: serializeAppointment(appt), ...(cancelToken ? { cancelToken } : {}) });
}

/* Guest booking: no account needed. */
router.post('/guest', bookingLimiter, validate({ body: guestBody }), async (req, res) => {
  await createAppointment(req, res, { name: req.body.name, email: req.body.email, phone: req.body.phone, message: req.body.message, user: null });
});

/* Logged-in booking: name/email come from the account. */
router.post('/', requireAuth, bookingLimiter, validate({ body: userBody }), async (req, res) => {
  const u = req.user;
  await createAppointment(req, res, { name: u.name, email: u.email, phone: req.body.phone || u.phone, message: req.body.message, user: u });
});

const listQuery = z.object({
  status: z.preprocess((v) => (v === '' ? undefined : v), z.enum(APPOINTMENT_STATUS).optional()),
  when: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['upcoming', 'past']).optional()),
});

function listFilter(base, q) {
  const f = { ...base };
  if (q.status) f.status = q.status;
  if (q.when === 'upcoming') f.scheduledAt = { $gte: new Date() };
  if (q.when === 'past') f.scheduledAt = { $lt: new Date() };
  return f;
}

/* Viewings I requested. */
router.get('/mine', requireAuth, validate({ query: listQuery }), async (req, res) => {
  const items = await Appointment.find(listFilter({ user: req.user._id }, req.valid.query))
    .sort({ scheduledAt: -1 })
    .limit(200)
    .populate('property', 'title slug location images price')
    .lean();
  res.set('Cache-Control', 'private, no-store').json({ items: items.map((a) => serializeAppointment(a, { includeContact: false })) });
});

/* Viewings requested on my listings. */
router.get('/received', requireAuth, validate({ query: listQuery }), async (req, res) => {
  const items = await Appointment.find(listFilter({ owner: req.user._id }, req.valid.query))
    .sort({ scheduledAt: -1 })
    .limit(200)
    .populate('property', 'title slug location images price')
    .lean();
  // The demo owner accounts are public: never show real visitors' contact details through them.
  const maskContact = Boolean(req.user.isDemo);
  res.set('Cache-Control', 'private, no-store').json({ items: items.map((a) => serializeAppointment(a, { maskContact })) });
});

/**
 * Confirm (owner only) or cancel (owner or the logged-in requester).
 * The transition is a single conditional update, so double clicks and races are harmless.
 */
router.patch(
  '/:id/status',
  requireAuth,
  validate({ params: z.object({ id: objectId }), body: z.object({ status: z.enum(['confirmed', 'cancelled']), reason: z.string().trim().max(300).optional().default('') }) }),
  async (req, res) => {
    const appt = await Appointment.findById(req.valid.params.id);
    if (!appt) throw notFound('Appointment not found.');
    const isOwner = appt.owner.equals(req.user._id);
    const isRequester = appt.user?.equals(req.user._id);
    if (!isOwner && !isRequester) throw forbidden('You can only manage your own appointments.');

    const { status, reason } = req.body;
    if (appt.status === status) {
      await appt.populate('property', 'title slug location images price');
      return res.json({ appointment: serializeAppointment(appt, { includeContact: isOwner, maskContact: req.user.isDemo }), unchanged: true });
    }
    let update;
    let from;
    if (status === 'confirmed') {
      if (!isOwner) throw forbidden('Only the property owner can confirm a viewing.');
      if (appt.scheduledAt < new Date()) throw badRequest('This viewing time has already passed.');
      from = ['pending'];
      update = { status: 'confirmed', active: true };
    } else {
      from = ['pending', 'confirmed'];
      update = { status: 'cancelled', active: false, cancelledBy: isOwner ? 'owner' : 'requester', cancelReason: reason };
    }
    const updated = await Appointment.findOneAndUpdate({ _id: appt._id, status: { $in: from } }, { $set: update }, { returnDocument: 'after' }).populate('property', 'title slug location images price');
    if (!updated) throw conflict(`This viewing is already ${appt.status}.`);

    const property = updated.property || { title: updated.propertySnapshot?.title, _id: appt.property, location: {} };
    if (isOwner) queueMail(statusChangedEmail(updated, property, status));
    else {
      const owner = await User.findById(appt.owner).lean();
      if (owner) queueMail(ownerCancelledEmail(owner, updated, property));
    }
    res.json({ appointment: serializeAppointment(updated, { includeContact: isOwner, maskContact: isOwner && req.user.isDemo }) });
  },
);

/* Guests manage their booking with the secret token from their confirmation email. */
const guestTokenBody = z.object({ token: z.string().min(20).max(100) });

async function loadGuestAppointment(req) {
  const appt = await Appointment.findById(req.valid.params.id).select('+cancelTokenHash').populate('property', 'title slug location images price');
  const given = Buffer.from(sha256(req.body.token));
  const ok = appt?.cancelTokenHash && crypto.timingSafeEqual(Buffer.from(appt.cancelTokenHash), given);
  if (!ok) throw notFound('This link is invalid. Check the link in your confirmation email.');
  return appt;
}

router.post('/:id/guest-lookup', bookingLimiter, validate({ params: z.object({ id: objectId }), body: guestTokenBody }), async (req, res) => {
  const appt = await loadGuestAppointment(req);
  res.set('Cache-Control', 'no-store').json({ appointment: serializeAppointment(appt) });
});

router.post('/:id/guest-cancel', bookingLimiter, validate({ params: z.object({ id: objectId }), body: guestTokenBody }), async (req, res) => {
  const appt = await loadGuestAppointment(req);
  if (appt.status === 'cancelled') return res.json({ appointment: serializeAppointment(appt), unchanged: true });
  const updated = await Appointment.findOneAndUpdate(
    { _id: appt._id, status: { $in: ['pending', 'confirmed'] } },
    { $set: { status: 'cancelled', active: false, cancelledBy: 'requester', cancelReason: 'Cancelled by guest' } },
    { returnDocument: 'after' },
  ).populate('property', 'title slug location images price');
  if (updated) {
    const owner = await User.findById(appt.owner).lean();
    if (owner && updated.property) queueMail(ownerCancelledEmail(owner, updated, updated.property));
  }
  res.json({ appointment: serializeAppointment(updated || appt) });
});

export default router;
