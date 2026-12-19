import mongoose from 'mongoose';
import config from './config.js';

mongoose.set('strictQuery', true);

export async function connectDb(uri = config.mongoUri, dbName = config.dbName) {
  if (!uri) throw new Error('MONGODB_URI is not set.');
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 15_000, maxPoolSize: 20 });
  // Create any missing indexes (idempotency relies on the unique ones). createIndexes() never drops
  // anything, unlike syncIndexes(); to remove obsolete indexes run `npm run db:sync-indexes` on purpose.
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
  return mongoose.connection;
}

export const disconnectDb = () => mongoose.disconnect();
