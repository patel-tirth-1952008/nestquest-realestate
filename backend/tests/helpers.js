/**
 * Test harness: isolated embedded MongoDB + the real Express app (no mocks of our own code).
 * Environment is set *before* the app's config module is imported.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.JWT_SECRET = 'test-secret-that-is-definitely-longer-than-32-chars';
process.env.MONGODB_URI = '';
process.env.IMAGEKIT_PRIVATE_KEY = '';
process.env.SMTP_HOST = '';
process.env.BREVO_API_KEY = '';
process.env.ANTHROPIC_API_KEY = '';
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nestquest-uploads-'));
process.env.RATE_LIMIT_DISABLED = process.env.RATE_LIMIT_DISABLED ?? 'true';

const { MongoMemoryServer } = await import('mongodb-memory-server');
const { default: request } = await import('supertest');

export { request };

export async function startTestApp() {
  // Generous start-up timeout: the first mongod launch on a cold Windows machine can be slow.
  const mem = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  const { connectDb, disconnectDb } = await import('../src/db.js');
  await connectDb(mem.getUri(), 'nestquest-test');
  const { createApp } = await import('../src/app.js');
  const app = createApp();
  return {
    app,
    async stop() {
      await disconnectDb();
      await mem.stop();
      fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true });
    },
  };
}

// Smallest valid images, so the byte-sniffing upload check passes.
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
export const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60, 1)]);

let n = 0;
export async function registerUser(app, overrides = {}) {
  n += 1;
  const body = { name: `Test User ${n}`, email: `user${n}-${Date.now()}@example.com`, password: 'Secret123', ...overrides };
  const res = await request(app).post('/api/auth/register').send(body).expect(201);
  return { token: res.body.token, user: res.body.user, password: body.password };
}

export const auth = (token) => ({ Authorization: `Bearer ${token}` });

/** Next valid viewing slot: tomorrow (IST) at the given time. */
export function slot(daysAhead = 1, hh = 11, mm = 0) {
  const ist = new Date(Date.now() + 330 * 60_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + daysAhead, hh, mm) - 330 * 60_000).toISOString();
}

export const PROPERTY_FIELDS = {
  title: 'Test 3 BHK in Andheri West',
  description: 'A lovely, airy three bedroom apartment close to the metro and the beach.',
  type: 'apartment',
  price: '15000000',
  areaSqft: '1400',
  bedrooms: '3',
  bathrooms: '2',
  locality: 'Andheri West',
  city: 'Mumbai',
  state: 'Maharashtra',
  pincode: '400053',
};

export function createProperty(app, token, fields = {}, images = 1, headers = {}) {
  let req = request(app).post('/api/properties').set(auth(token)).set(headers);
  for (const [k, v] of Object.entries({ ...PROPERTY_FIELDS, ...fields })) {
    if (Array.isArray(v)) v.forEach((x) => (req = req.field(k, x)));
    else req = req.field(k, v);
  }
  for (let i = 0; i < images; i += 1) req = req.attach('images', i % 2 ? JPG : PNG, `photo${i}.${i % 2 ? 'jpg' : 'png'}`);
  return req;
}
