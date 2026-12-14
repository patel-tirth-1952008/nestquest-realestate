import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, request, registerUser, createProperty } from './helpers.js';

let ctx;
before(async () => {
  ctx = await startTestApp();
});
after(() => ctx.stop());

test('security headers from Helmet', async () => {
  const res = await request(ctx.app).get('/api/health').expect(200);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['x-frame-options'], 'SAMEORIGIN');
  assert.match(res.headers['content-security-policy'], /default-src 'none'/);
  assert.equal(res.headers['x-powered-by'], undefined);
});

test('CORS allows only the configured frontend origin', async () => {
  const ok = await request(ctx.app).get('/api/properties').set('Origin', 'http://localhost:5173').expect(200);
  assert.equal(ok.headers['access-control-allow-origin'], 'http://localhost:5173');
  const evil = await request(ctx.app).get('/api/properties').set('Origin', 'https://evil.example').expect(403);
  assert.equal(evil.headers['access-control-allow-origin'], undefined);
  const pre = await request(ctx.app).options('/api/properties').set('Origin', 'http://localhost:5173').set('Access-Control-Request-Method', 'POST').set('Access-Control-Request-Headers', 'authorization,idempotency-key');
  assert.equal(pre.status, 204);
  assert.match(pre.headers['access-control-allow-headers'], /Idempotency-Key/i);
});

test('robots.txt and sitemap.xml', async () => {
  const robots = await request(ctx.app).get('/robots.txt').expect(200);
  assert.match(robots.text, /Disallow: \/api\//);
  const { token } = await registerUser(ctx.app);
  const p = (await createProperty(ctx.app, token, { title: 'Sitemap & <friends> flat' }).expect(201)).body.property;
  const { cache } = await import('../src/lib/cache.js');
  cache.bust();
  const sm = await request(ctx.app).get('/sitemap.xml').expect(200);
  assert.match(sm.headers['content-type'], /xml/);
  assert.ok(sm.text.includes(`http://localhost:5173/properties/${p.slug}`));
  assert.ok(sm.text.includes('<loc>http://localhost:5173/</loc>'));
});

test('oversized and malformed JSON bodies are rejected cleanly', async () => {
  await request(ctx.app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":').expect(400);
  const big = await request(ctx.app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x'.repeat(200_000) });
  assert.equal(big.status, 413);
});

test('unknown routes are JSON 404s; AI hub is off by default', async () => {
  const res = await request(ctx.app).get('/api/nope').expect(404);
  assert.ok(res.body.error);
  await request(ctx.app).get('/api/ai/status').expect(404);
});

test('rate limiter returns 429 with standard headers', async () => {
  const { rateLimit } = await import('express-rate-limit');
  const express = (await import('express')).default;
  const app = express();
  app.use(rateLimit({ windowMs: 60_000, limit: 2, standardHeaders: 'draft-8', legacyHeaders: false }));
  app.get('/', (_req, res) => res.send('ok'));
  await request(app).get('/').expect(200);
  await request(app).get('/').expect(200);
  const limited = await request(app).get('/').expect(429);
  assert.ok(limited.headers.ratelimit);
});
