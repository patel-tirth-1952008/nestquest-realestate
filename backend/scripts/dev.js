/**
 * Zero-setup local API: if MONGODB_URI is not set, starts an embedded MongoDB (persisted in
 * backend/.mongo-data), seeds demo data on first run, then boots the API.
 * Usage: npm run dev     (set MONGODB_URI in backend/.env to use Atlas instead)
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DB_PORT = 27037;

const portInUse = (port) =>
  new Promise((resolve) => {
    const s = net.connect({ port, host: '127.0.0.1' });
    s.setTimeout(1000);
    s.once('connect', () => (s.destroy(), resolve(true)));
    s.once('timeout', () => (s.destroy(), resolve(false)));
    s.once('error', () => resolve(false));
  });

const { default: config } = await import('../src/config.js');
let mongoUri = config.mongoUri;
let mem;

if (await portInUse(config.port)) {
  console.error(`\n  ✖ Port ${config.port} is already in use. Is the API already running? Stop it (Ctrl+C) or set PORT in backend/.env.\n`);
  process.exit(1);
}

if (!mongoUri) {
  if (await portInUse(DB_PORT)) {
    console.error(`\n  ✖ Port ${DB_PORT} is busy: another copy of the dev API (embedded MongoDB) is probably running. Stop it first.\n`);
    process.exit(1);
  }
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const dbPath = path.resolve(here, '../.mongo-data');
  fs.mkdirSync(dbPath, { recursive: true });
  console.log('Starting embedded MongoDB (first run downloads ~100 MB, please wait)...');
  mem = await MongoMemoryServer.create({ instance: { dbPath, port: DB_PORT, storageEngine: 'wiredTiger' } });
  mongoUri = mem.getUri();
  console.log(`Embedded MongoDB ready at ${mongoUri}`);
}

const { connectDb, disconnectDb } = await import('../src/db.js');
const { Property } = await import('../src/models/Property.js');
await connectDb(mongoUri);
if (process.env.RESEED === 'true' || (await Property.estimatedDocumentCount()) === 0) {
  const { seed } = await import('../src/seed/seed.js');
  await seed({ log: console.log, reset: process.env.RESEED === 'true' });
}
await disconnectDb();

const { start } = await import('../src/server.js');
await start({ mongoUri });
if (mem) process.on('exit', () => mem.stop({ doCleanup: false }));
