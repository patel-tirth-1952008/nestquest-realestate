import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, request } from './helpers.js';

let ctx;
before(async () => {
  ctx = await startTestApp();
});
after(() => ctx.stop());

test('demo seed: flags demo data, keeps sample visits in the future, never touches real bookings', async () => {
  const { seed } = await import('../src/seed/seed.js');
  const { Appointment } = await import('../src/models/Appointment.js');
  const { User } = await import('../src/models/User.js');
  const { Property } = await import('../src/models/Property.js');
  await seed();
  assert.ok(await User.exists({ email: 'priya@nestquest.demo', isDemo: true }));
  assert.equal(await Property.countDocuments({ isDemo: true }), 16);
  assert.equal(await Property.countDocuments({ 'location.cityKey': { $exists: false } }), 0);

  // A real booking, and the sample visits all ageing into the past.
  const p = await Property.findOne({ isDemo: true });
  await Appointment.create({ property: p._id, owner: p.owner, name: 'Real Person', email: 'real@example.com', scheduledAt: new Date(Date.now() - 86_400_000), isGuest: true });
  await Appointment.updateMany({ isDemo: true }, { $set: { scheduledAt: new Date(Date.now() - 86_400_000) } });

  await seed(); // next boot
  assert.equal(await Appointment.countDocuments({ isDemo: true, scheduledAt: { $gt: new Date() } }), 4);
  assert.ok(await Appointment.exists({ email: 'real@example.com' }), 'real bookings are kept');

  // Seeding again changes nothing and the demo listing stays searchable by alias.
  await seed();
  assert.equal(await Property.countDocuments({ isDemo: true }), 16);
  const res = await request(ctx.app).get('/api/properties').query({ location: 'bangalore' }).expect(200);
  assert.ok(res.body.total >= 2);
});
