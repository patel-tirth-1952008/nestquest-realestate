/** Seed a real database (e.g. Atlas): MONGODB_URI=... npm run seed   (add RESEED=true to wipe first) */
const { connectDb, disconnectDb } = await import('../src/db.js');
const { seed } = await import('../src/seed/seed.js');
await connectDb();
await seed({ log: console.log, reset: process.env.RESEED === 'true' });
await disconnectDb();
