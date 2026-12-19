import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, request, registerUser, auth, createProperty, slot } from './helpers.js';

let ctx;
let owner;
let buyer;
let stranger;
let property;
before(async () => {
  ctx = await startTestApp();
  owner = await registerUser(ctx.app);
  buyer = await registerUser(ctx.app);
  stranger = await registerUser(ctx.app);
  property = (await createProperty(ctx.app, owner.token).expect(201)).body.property;
});
after(() => ctx.stop());

test('guest can book a viewing without an account, and cancel with the emailed token', async () => {
  const { devOutbox } = await import('../src/lib/mailer.js');
  const res = await request(ctx.app)
    .post('/api/appointments/guest')
    .send({ propertyId: property.id, name: 'Guest Gita', email: 'gita@example.com', phone: '9876501234', scheduledAt: slot(1, 10, 30), message: 'Hi' })
    .expect(201);
  assert.equal(res.body.appointment.status, 'pending');
  assert.equal(res.body.appointment.isGuest, true);
  assert.ok(res.body.cancelToken);

  await new Promise((r) => setTimeout(r, 50));
  assert.ok(devOutbox.some((m) => m.to === 'gita@example.com'), 'guest gets a confirmation email');
  assert.ok(devOutbox.some((m) => m.to === owner.user.email && /New viewing request/.test(m.subject)), 'owner is notified');

  const id = res.body.appointment.id;
  await request(ctx.app).post(`/api/appointments/${id}/guest-cancel`).send({ token: 'x'.repeat(32) }).expect(404);
  const look = await request(ctx.app).post(`/api/appointments/${id}/guest-lookup`).send({ token: res.body.cancelToken }).expect(200);
  assert.equal(look.body.appointment.property.title, property.title);
  const c = await request(ctx.app).post(`/api/appointments/${id}/guest-cancel`).send({ token: res.body.cancelToken }).expect(200);
  assert.equal(c.body.appointment.status, 'cancelled');
  const again = await request(ctx.app).post(`/api/appointments/${id}/guest-cancel`).send({ token: res.body.cancelToken }).expect(200);
  assert.equal(again.body.unchanged, true);
});

test('slot rules: future, within 60 days, 9am-7pm IST, half-hour steps', async () => {
  const base = { propertyId: property.id, name: 'Slot Tester', email: 'slot@example.com' };
  await request(ctx.app).post('/api/appointments/guest').send({ ...base, scheduledAt: new Date(Date.now() - 86400000).toISOString() }).expect(400);
  await request(ctx.app).post('/api/appointments/guest').send({ ...base, scheduledAt: slot(1, 22, 0) }).expect(400);
  await request(ctx.app).post('/api/appointments/guest').send({ ...base, scheduledAt: slot(1, 11, 15) }).expect(400);
  await request(ctx.app).post('/api/appointments/guest').send({ ...base, scheduledAt: slot(90, 11, 0) }).expect(400);
  await request(ctx.app).post('/api/appointments/guest').send({ ...base, email: 'bad' , scheduledAt: slot(1, 11, 0) }).expect(400);
});

test('logged-in booking is idempotent and blocks double-booking the same slot', async () => {
  const when = slot(2, 15, 0);
  const key = `appt-${Date.now()}`;
  const a = await request(ctx.app).post('/api/appointments').set(auth(buyer.token)).set('Idempotency-Key', key).send({ propertyId: property.id, scheduledAt: when }).expect(201);
  const b = await request(ctx.app).post('/api/appointments').set(auth(buyer.token)).set('Idempotency-Key', key).send({ propertyId: property.id, scheduledAt: when }).expect(200);
  assert.equal(a.body.appointment.id, b.body.appointment.id);
  assert.equal(a.body.appointment.name, buyer.user.name, 'name comes from the account');
  assert.equal(a.body.cancelToken, undefined, 'members do not need a token');
  await request(ctx.app).post('/api/appointments').set(auth(buyer.token)).send({ propertyId: property.id, scheduledAt: when }).expect(409);
  // Someone else replaying the key cannot read that booking.
  await request(ctx.app).post('/api/appointments').set(auth(stranger.token)).set('Idempotency-Key', key).send({ propertyId: property.id, scheduledAt: when }).expect(409);
});

test('owners cannot book their own listing', async () => {
  await request(ctx.app).post('/api/appointments').set(auth(owner.token)).send({ propertyId: property.id, scheduledAt: slot(3, 12, 0) }).expect(400);
});

test('dashboard lists: mine vs received; owner confirms, strangers are blocked, requester cancels', async () => {
  const appt = (await request(ctx.app).post('/api/appointments').set(auth(buyer.token)).send({ propertyId: property.id, scheduledAt: slot(4, 12, 30), message: 'Evening works too' }).expect(201)).body.appointment;

  const mine = await request(ctx.app).get('/api/appointments/mine').set(auth(buyer.token)).expect(200);
  assert.ok(mine.body.items.some((a) => a.id === appt.id));
  const received = await request(ctx.app).get('/api/appointments/received').set(auth(owner.token)).expect(200);
  const r = received.body.items.find((a) => a.id === appt.id);
  assert.equal(r.email, buyer.user.email, 'owner sees requester contact');
  const strangerRecv = await request(ctx.app).get('/api/appointments/received').set(auth(stranger.token)).expect(200);
  assert.equal(strangerRecv.body.items.length, 0);

  await request(ctx.app).patch(`/api/appointments/${appt.id}/status`).set(auth(stranger.token)).send({ status: 'cancelled' }).expect(403);
  await request(ctx.app).patch(`/api/appointments/${appt.id}/status`).set(auth(buyer.token)).send({ status: 'confirmed' }).expect(403);

  const conf = await request(ctx.app).patch(`/api/appointments/${appt.id}/status`).set(auth(owner.token)).send({ status: 'confirmed' }).expect(200);
  assert.equal(conf.body.appointment.status, 'confirmed');
  const twice = await request(ctx.app).patch(`/api/appointments/${appt.id}/status`).set(auth(owner.token)).send({ status: 'confirmed' }).expect(200);
  assert.equal(twice.body.unchanged, true);

  const cancel = await request(ctx.app).patch(`/api/appointments/${appt.id}/status`).set(auth(buyer.token)).send({ status: 'cancelled', reason: 'Plans changed' }).expect(200);
  assert.equal(cancel.body.appointment.status, 'cancelled');
  assert.equal(cancel.body.appointment.cancelledBy, 'requester');
  await request(ctx.app).patch(`/api/appointments/${appt.id}/status`).set(auth(owner.token)).send({ status: 'confirmed' }).expect(409);

  // The slot is free again after cancelling.
  await request(ctx.app).post('/api/appointments').set(auth(buyer.token)).send({ propertyId: property.id, scheduledAt: slot(4, 12, 30) }).expect(201);
});

test('deleting a listing cancels its open viewings but keeps them readable', async () => {
  const p = (await createProperty(ctx.app, owner.token, { title: 'Soon to be removed' }).expect(201)).body.property;
  const appt = (await request(ctx.app).post('/api/appointments').set(auth(buyer.token)).send({ propertyId: p.id, scheduledAt: slot(5, 10, 0) }).expect(201)).body.appointment;
  await request(ctx.app).delete(`/api/properties/${p.id}`).set(auth(owner.token)).expect(200);
  const mine = await request(ctx.app).get('/api/appointments/mine').set(auth(buyer.token)).expect(200);
  const a = mine.body.items.find((x) => x.id === appt.id);
  assert.equal(a.status, 'cancelled');
  assert.equal(a.property.title, 'Soon to be removed');
  assert.equal(a.property.removed, true);
});

test('a replayed guest booking gets a fresh, working cancel token', async () => {
  const key = `guest-replay-${Date.now()}`;
  const body = { propertyId: property.id, name: 'Replay Rani', email: 'replay@example.com', scheduledAt: slot(6, 10, 0) };
  const first = await request(ctx.app).post('/api/appointments/guest').set('Idempotency-Key', key).send(body).expect(201);
  const again = await request(ctx.app).post('/api/appointments/guest').set('Idempotency-Key', key).send(body).expect(200);
  assert.equal(again.body.appointment.id, first.body.appointment.id);
  assert.ok(again.body.cancelToken);
  await request(ctx.app).post(`/api/appointments/${first.body.appointment.id}/guest-lookup`).send({ token: again.body.cancelToken }).expect(200);
});

test('one email address can make at most 5 viewing requests a day (inbox-flood guard)', async () => {
  const email = `flood${Date.now()}@example.com`;
  for (let i = 0; i < 5; i += 1) {
    const r = await request(ctx.app).post('/api/appointments/guest').send({ propertyId: property.id, name: 'Flood', email, scheduledAt: slot(7, 10 + i, 0) }).expect(201);
    await request(ctx.app).post(`/api/appointments/${r.body.appointment.id}/guest-cancel`).send({ token: r.body.cancelToken }).expect(200);
  }
  const sixth = await request(ctx.app).post('/api/appointments/guest').send({ propertyId: property.id, name: 'Flood', email, scheduledAt: slot(8, 10, 0) }).expect(429);
  assert.match(sixth.body.error, /last 24 hours/);
});

test('demo owners see masked visitor contact details', async () => {
  const { User } = await import('../src/models/User.js');
  const demoOwner = await registerUser(ctx.app);
  const p = (await createProperty(ctx.app, demoOwner.token, { title: 'Masked contact listing' }).expect(201)).body.property;
  await request(ctx.app).post('/api/appointments/guest').send({ propertyId: p.id, name: 'Private Priya', email: 'private.person@gmail.com', phone: '9876501234', scheduledAt: slot(9, 11, 0) }).expect(201);
  await User.updateOne({ email: demoOwner.user.email }, { $set: { isDemo: true } });
  const list = await request(ctx.app).get('/api/appointments/received').set(auth(demoOwner.token)).expect(200);
  const a = list.body.items.find((x) => x.name === 'Private Priya');
  assert.equal(a.email, 'pr•••@gmail.com');
  assert.equal(a.phone, '98••••••34');
  assert.equal(a.contactHidden, true);
});

test('dashboard snapshot follows the listing cover photo', async () => {
  const p = (await createProperty(ctx.app, owner.token, { title: 'Cover photo follows' }, 2).expect(201)).body.property;
  await request(ctx.app).post('/api/appointments').set(auth(buyer.token)).send({ propertyId: p.id, scheduledAt: slot(10, 10, 0) }).expect(201);
  const upd = await request(ctx.app).patch(`/api/properties/${p.id}`).set(auth(owner.token)).field('removeImageIds', p.images[0].id).expect(200);
  const { Appointment } = await import('../src/models/Appointment.js');
  const a = await Appointment.findOne({ property: p.id }).lean();
  assert.equal(a.propertySnapshot.image, upd.body.property.images[0].url);
});
