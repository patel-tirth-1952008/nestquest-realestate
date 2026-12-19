/** Seeds demo users, properties and appointments. Idempotent per demo email / title. */
import crypto from 'node:crypto';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';
import { Appointment } from '../models/Appointment.js';
import { cache } from '../lib/cache.js';
import { cityKey } from '../lib/search.js';
import { DEMO_PASSWORD, users, properties, appointments, img } from './data.js';

function istSlot(dayOffset, hhmm) {
  const now = new Date();
  const ist = new Date(now.getTime() + 330 * 60_000);
  const [h, m] = hhmm.split(':').map(Number);
  const utcMs = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + dayOffset, h, m) - 330 * 60_000;
  return new Date(utcMs);
}

/** One-off data fixes for documents written by older versions (safe to run on every boot). */
export async function backfill() {
  const missing = await Property.find({ 'location.cityKey': { $exists: false } }).select('location.city').lean();
  for (const p of missing) await Property.updateOne({ _id: p._id }, { $set: { 'location.cityKey': cityKey(p.location.city) } });
  if (missing.length) cache.bust();
}

export async function seed({ log = () => {}, reset = false } = {}) {
  if (reset) {
    await Promise.all([User.deleteMany({ email: /@nestquest\.demo$/ }), Property.deleteMany({}), Appointment.deleteMany({})]);
  }
  const byKey = {};
  for (const u of users) {
    let user = await User.findOne({ email: u.email });
    if (!user) {
      user = new User({ name: u.name, email: u.email, phone: u.phone, isDemo: true });
      await user.setPassword(DEMO_PASSWORD);
      await user.save();
    }
    if (!user.isDemo) await User.updateOne({ _id: user._id }, { $set: { isDemo: true } });
    byKey[u.key] = user;
  }

  const created = [];
  for (const [i, p] of properties.entries()) {
    const owner = byKey[p.owner];
    let doc = await Property.findOne({ owner: owner._id, title: p.title });
    if (!doc) {
      const slug = `${p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)}-${crypto.randomBytes(3).toString('hex')}`;
      doc = await Property.create({
        ...p,
        owner: owner._id,
        slug,
        isDemo: true,
        images: p.images.map(img),
        // Stagger createdAt so "newest" sorting looks natural.
        createdAt: new Date(Date.now() - (properties.length - i) * 7 * 3_600_000),
      });
    }
    else if (!doc.isDemo) await Property.updateOne({ _id: doc._id }, { $set: { isDemo: true } });
    created.push(doc);
  }

  // Sample visits are dated relative to "now". Once they have passed, replace them with fresh
  // upcoming ones, so whoever opens the demo next week still has requests to confirm.
  // Only seeded visits (isDemo) are touched, never real bookings.
  const upcomingDemo = await Appointment.countDocuments({ isDemo: true, scheduledAt: { $gt: new Date() }, status: { $ne: 'cancelled' } });
  if (upcomingDemo < appointments.length) {
    await Appointment.deleteMany({ isDemo: true });
    for (const a of appointments) {
      const prop = created[a.property];
      const requester = a.by ? byKey[a.by] : null;
      const who = requester ? { name: requester.name, email: requester.email, phone: requester.phone } : a.guest;
      await Appointment.create({
        property: prop._id,
        owner: prop.owner,
        user: requester?._id ?? null,
        isGuest: !requester,
        ...who,
        message: a.message,
        scheduledAt: istSlot(a.dayOffset, a.time),
        status: a.status,
        isDemo: true,
        cancelTokenHash: requester ? undefined : crypto.createHash('sha256').update(crypto.randomBytes(24).toString('base64url')).digest('hex'),
        propertySnapshot: { title: prop.title, city: prop.location.city, locality: prop.location.locality, image: prop.images[0]?.url, slug: prop.slug },
      });
    }
  }
  cache.bust();
  log(`[seed] ${Object.keys(byKey).length} demo users, ${created.length} properties ready. Demo password: ${DEMO_PASSWORD}`);
}
