/**
 * Make the database's indexes match the schemas exactly (creates missing ones AND drops obsolete
 * ones). Run deliberately, not at boot:  MONGODB_URI=... npm run db:sync-indexes
 */
import mongoose from 'mongoose';
const { connectDb, disconnectDb } = await import('../src/db.js');
await connectDb();
for (const model of Object.values(mongoose.models)) {
  const diff = await model.diffIndexes();
  console.log(`${model.modelName}: create ${JSON.stringify(diff.toCreate.map((i) => i.key ?? i))}, drop ${JSON.stringify(diff.toDrop)}`);
  await model.syncIndexes();
}
await disconnectDb();
