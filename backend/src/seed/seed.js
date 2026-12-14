/** Seeds demo users, properties and appointments. Idempotent per demo email / title. */
import crypto from 'node:crypto';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';
import { Appointment } from '../models/Appointment.js';
import { cache } from '../lib/cache.js';
import { DEMO_PASSWORD, users, properties, appointments, img } from './data.js';

function istSlot(dayOffset, hhmm) {
  const now = new Date();
  const ist = new Date(now.getTime() + 330 * 60_000);
  const [h, m] = hhmm.split(':').map(Number);
  const utcMs = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + dayOffset, h, m) - 330 * 60_000;
  return new Date(utcMs);
}

export async function seed({ log = () => {}, reset = false } = {}) {
  if (reset) {
    await Promise.all([User.deleteMany({ email: /@nestquest\.demo$/ }), Property.deleteMany({}), Appointment.deleteMany({})]);
  }
  const byKey = {};
  for (const u of users) {
    let user = await User.findOne({ email: u.email });
    if (!user) {
      user = new User({ name: u.name, email: u.email, phone: u.phone });
      await user.setPassword(DEMO_PASSWORD);
      await user.save();
    }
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
        images: p.images.map(img),
        // Stagger createdAt so "newest" sorting looks natural.
        createdAt: new Date(Date.now() - (properties.length - i) * 7 * 3_600_000),
      });
    }
    created.push(doc);
  }

  if (!(await Appointment.estimatedDocumentCount())) {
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
        cancelTokenHash: requester ? undefined : crypto.createHash('sha256').update(crypto.randomBytes(24).toString('base64url')).digest('hex'),
        propertySnapshot: { title: prop.title, city: prop.location.city, locality: prop.location.locality, image: prop.images[0]?.url, slug: prop.slug },
      });
    }
  }
  cache.bust();
  log(`[seed] ${Object.keys(byKey).length} demo users, ${created.length} properties ready. Demo password: ${DEMO_PASSWORD}`);
}
