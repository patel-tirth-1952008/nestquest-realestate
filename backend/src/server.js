import { pathToFileURL } from 'node:url';
import config, { assertProductionConfig } from './config.js';
import { createApp } from './app.js';
import { connectDb, disconnectDb } from './db.js';

export async function start({ mongoUri } = {}) {
  assertProductionConfig();
  await connectDb(mongoUri || config.mongoUri);
  const { backfill, seed } = await import('./seed/seed.js');
  await backfill();
  // Demo data is idempotent: missing demo users/listings are recreated on every boot.
  if (config.demoMode) await seed({ log: console.log });
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`NestQuest API listening on http://localhost:${config.port} (${config.nodeEnv})`);
  });
  server.keepAliveTimeout = 65_000; // longer than Render's load balancer idle timeout

  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    console.log(`${signal} received, shutting down...`);
    server.close(async () => {
      await disconnectDb().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  return server;
}

// `node src/server.js` (production). scripts/dev.js imports start() instead.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start().catch((err) => {
    console.error('Failed to start:', err.message);
    process.exit(1);
  });
}
