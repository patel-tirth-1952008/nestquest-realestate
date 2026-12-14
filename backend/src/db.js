import mongoose from 'mongoose';
import config from './config.js';

mongoose.set('strictQuery', true);

export async function connectDb(uri = config.mongoUri, dbName = config.dbName) {
  if (!uri) throw new Error('MONGODB_URI is not set.');
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 15_000, maxPoolSize: 20 });
  // Make sure unique / partial indexes exist before we accept traffic (idempotency relies on them).
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  return mongoose.connection;
}

export const disconnectDb = () => mongoose.disconnect();
