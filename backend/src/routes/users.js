import { Router } from 'express';
import { requireAuth, signToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { z, objectId, nameSchema, passwordSchema, phoneSchema } from '../validation.js';
import { authLimiter, writeLimiter } from '../middleware/rateLimiters.js';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';
import { HttpError, badRequest, forbidden, notFound } from '../lib/httpError.js';
import { serializeProperty } from './properties.js';

const router = Router();
router.use(requireAuth);

const MAX_SAVED = 200;
const noDemo = (req, _res, next) => {
  if (req.user.isDemo) throw forbidden("Demo accounts are shared by every reviewer, so their profile and password can't be changed. Register your own account to try this.");
  next();
};

router.get('/me', (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json({ user: req.user.toPublic() });
});

// Partial update: only the fields that are sent change (no defaults, so the phone is never wiped).
router.patch('/me', noDemo, validate({ body: z.object({ name: nameSchema.optional(), phone: phoneSchema.optional() }) }), async (req, res) => {
  if (req.body.name !== undefined) req.user.name = req.body.name;
  if (req.body.phone !== undefined) req.user.phone = req.body.phone;
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

router.post(
  '/me/password',
  noDemo,
  authLimiter,
  validate({ body: z.object({ currentPassword: z.string().min(1).max(200), newPassword: passwordSchema }) }),
  async (req, res) => {
    const user = await User.findById(req.user._id).select('+passwordHash');
    // 400, not 401: a typo here must not look like an expired session to the frontend.
    if (!(await user.checkPassword(req.body.currentPassword))) throw badRequest('Your current password is incorrect.', { fields: { currentPassword: 'Your current password is incorrect.' } });
    await user.setPassword(req.body.newPassword);
    user.tokenVersion += 1;
    user.resetTokenHash = undefined; // an old "forgot password" link must stop working too
    user.resetTokenExpires = undefined;
    await user.save();
    res.json({ message: 'Password changed.', token: signToken(user) });
  },
);

/* ------------------------------------------------------------ saved (shortlisted) properties */

router.get('/me/saved', async (req, res) => {
  const ids = req.user.saved ?? [];
  const props = await Property.find({ _id: { $in: ids } }).lean();
  const byId = new Map(props.map((p) => [p._id.toString(), p]));
  // Most recently saved first; listings deleted since are simply skipped.
  const items = [...ids].reverse().map((id) => byId.get(id.toString())).filter(Boolean).map((p) => serializeProperty(p));
  res.set('Cache-Control', 'private, no-store').json({ ids: items.map((p) => p.id), items });
});

const savedParam = z.object({ propertyId: objectId });

router.put('/me/saved/:propertyId', writeLimiter, validate({ params: savedParam }), async (req, res) => {
  const { propertyId } = req.valid.params;
  if (!(await Property.exists({ _id: propertyId }))) throw notFound('This property does not exist or has been removed.');
  // Idempotent ($addToSet) and capped atomically: saving twice or double-clicking is harmless.
  const r = await User.updateOne({ _id: req.user._id, [`saved.${MAX_SAVED - 1}`]: { $exists: false } }, { $addToSet: { saved: propertyId } });
  if (!r.matchedCount && !req.user.saved.some((id) => id.equals(propertyId))) throw new HttpError(400, `You can save up to ${MAX_SAVED} properties. Remove some first.`);
  res.json({ saved: true, propertyId });
});

router.delete('/me/saved/:propertyId', writeLimiter, validate({ params: savedParam }), async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $pull: { saved: req.valid.params.propertyId } });
  res.json({ saved: false, propertyId: req.valid.params.propertyId });
});

export default router;
