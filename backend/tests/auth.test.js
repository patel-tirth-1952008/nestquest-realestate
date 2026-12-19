import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, request, registerUser, auth } from './helpers.js';

let ctx;
before(async () => {
  ctx = await startTestApp();
});
after(() => ctx.stop());

test('register -> login -> GET /api/users/me', async () => {
  const email = `asha${Date.now()}@example.com`;
  const reg = await request(ctx.app).post('/api/auth/register').send({ name: 'Asha', email, password: 'Secret123', phone: '9876543210' }).expect(201);
  assert.ok(reg.body.token);
  assert.equal(reg.body.user.email, email);
  assert.equal(reg.body.user.passwordHash, undefined, 'never leaks the hash');

  const login = await request(ctx.app).post('/api/auth/login').send({ email: email.toUpperCase(), password: 'Secret123' }).expect(200);
  const me = await request(ctx.app).get('/api/users/me').set(auth(login.body.token)).expect(200);
  assert.equal(me.body.user.name, 'Asha');
});

test('duplicate email, weak password and bad phone are rejected', async () => {
  const { user } = await registerUser(ctx.app);
  await request(ctx.app).post('/api/auth/register').send({ name: 'Dup', email: user.email, password: 'Secret123' }).expect(409);
  const weak = await request(ctx.app).post('/api/auth/register').send({ name: 'Weak', email: 'weak@example.com', password: 'short' }).expect(400);
  assert.match(weak.body.error, /at least 8/);
  await request(ctx.app).post('/api/auth/register').send({ name: 'Ph', email: 'ph@example.com', password: 'Secret123', phone: '12345' }).expect(400);
});

test('wrong password and unknown email give the same generic 401', async () => {
  const { user } = await registerUser(ctx.app);
  const a = await request(ctx.app).post('/api/auth/login').send({ email: user.email, password: 'Wrong1234' }).expect(401);
  const b = await request(ctx.app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'Wrong1234' }).expect(401);
  assert.equal(a.body.error, b.body.error);
});

test('protected routes need a valid token', async () => {
  await request(ctx.app).get('/api/users/me').expect(401);
  await request(ctx.app).get('/api/users/me').set(auth('not.a.jwt')).expect(401);
});

test('NoSQL operator injection in login body is rejected by validation', async () => {
  await request(ctx.app).post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } }).expect(400);
});

test('forgot password -> email with link -> reset -> old token revoked, new password works', async () => {
  const { devOutbox } = await import('../src/lib/mailer.js');
  const { user, token: oldToken } = await registerUser(ctx.app);

  const unknown = await request(ctx.app).post('/api/auth/forgot-password').send({ email: 'ghost@example.com' }).expect(200);
  const res = await request(ctx.app).post('/api/auth/forgot-password').send({ email: user.email }).expect(200);
  assert.equal(unknown.body.message, res.body.message, 'same answer for unknown emails');

  await new Promise((r) => setTimeout(r, 50));
  const mail = devOutbox.findLast((m) => m.to === user.email);
  assert.ok(mail, 'reset email was sent');
  const token = /reset-password\?token=([\w-]+)/.exec(mail.text)[1];

  await request(ctx.app).post('/api/auth/reset-password').send({ token: 'x'.repeat(43), password: 'NewSecret99' }).expect(400);
  const reset = await request(ctx.app).post('/api/auth/reset-password').send({ token, password: 'NewSecret99' }).expect(200);
  assert.ok(reset.body.token);
  await request(ctx.app).post('/api/auth/reset-password').send({ token, password: 'Another99x' }).expect(400); // single use

  await request(ctx.app).get('/api/users/me').set(auth(oldToken)).expect(401); // sessions revoked
  await request(ctx.app).post('/api/auth/login').send({ email: user.email, password: 'NewSecret99' }).expect(200);
});

test('profile update and change password', async () => {
  const { token } = await registerUser(ctx.app);
  const upd = await request(ctx.app).patch('/api/users/me').set(auth(token)).send({ name: 'Renamed', phone: '9123456780' }).expect(200);
  assert.equal(upd.body.user.name, 'Renamed');
  const wrong = await request(ctx.app).post('/api/users/me/password').set(auth(token)).send({ currentPassword: 'nope', newPassword: 'Changed123' }).expect(400);
  assert.match(wrong.body.error, /current password is incorrect/);
  await request(ctx.app).get('/api/users/me').set(auth(token)).expect(200); // a typo must not end the session
  const ch = await request(ctx.app).post('/api/users/me/password').set(auth(token)).send({ currentPassword: 'Secret123', newPassword: 'Changed123' }).expect(200);
  await request(ctx.app).get('/api/users/me').set(auth(token)).expect(401);
  await request(ctx.app).get('/api/users/me').set(auth(ch.body.token)).expect(200);
});

test('PATCH /me is partial: changing only the name keeps the phone', async () => {
  const { token } = await registerUser(ctx.app, { phone: '9876543210' });
  const res = await request(ctx.app).patch('/api/users/me').set(auth(token)).send({ name: 'Only Name' }).expect(200);
  assert.equal(res.body.user.name, 'Only Name');
  assert.equal(res.body.user.phone, '9876543210');
});

test('401s say why: AUTH_REQUIRED vs SESSION_EXPIRED', async () => {
  const a = await request(ctx.app).get('/api/users/me').expect(401);
  assert.equal(a.body.code, 'AUTH_REQUIRED');
  const b = await request(ctx.app).get('/api/users/me').set(auth('bad.token.here')).expect(401);
  assert.equal(b.body.code, 'SESSION_EXPIRED');
});

test('changing the password also kills an outstanding reset link', async () => {
  const { devOutbox } = await import('../src/lib/mailer.js');
  const { user, token } = await registerUser(ctx.app);
  await request(ctx.app).post('/api/auth/forgot-password').send({ email: user.email }).expect(200);
  await new Promise((r) => setTimeout(r, 50));
  const link = /reset-password\?token=([\w-]+)/.exec(devOutbox.findLast((m) => m.to === user.email).text)[1];
  await request(ctx.app).post('/api/users/me/password').set(auth(token)).send({ currentPassword: 'Secret123', newPassword: 'Changed123' }).expect(200);
  await request(ctx.app).post('/api/auth/reset-password').send({ token: link, password: 'Hijack123' }).expect(400);
});

test('shared demo accounts cannot change profile or password', async () => {
  const { User } = await import('../src/models/User.js');
  const { token, user } = await registerUser(ctx.app);
  await User.updateOne({ email: user.email }, { $set: { isDemo: true } });
  await request(ctx.app).patch('/api/users/me').set(auth(token)).send({ name: 'Vandal' }).expect(403);
  await request(ctx.app).post('/api/users/me/password').set(auth(token)).send({ currentPassword: 'Secret123', newPassword: 'Takeover123' }).expect(403);
});

test('mail budget: routine mail stops at the daily cap, password resets get headroom', async () => {
  const { sendMail, resetMailBudget } = await import('../src/lib/mailer.js');
  const { default: config } = await import('../src/config.js');
  resetMailBudget();
  const msg = { to: 'x@example.com', subject: 's', text: 't', html: 't' };
  for (let i = 0; i < config.mail.dailyLimit; i += 1) assert.equal((await sendMail(msg)).ok, true);
  assert.equal((await sendMail(msg)).via, 'over-budget');
  assert.equal((await sendMail(msg, { critical: true })).ok, true);
  resetMailBudget();
});
