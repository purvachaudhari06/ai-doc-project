import { MongoClient } from 'mongodb';

let client;
let db;

export async function connectDB() {
  client = new MongoClient(process.env.MONGO_URI);
  await client.connect();
  db = client.db(process.env.DB_NAME || 'purva_06');
  console.log('Connected to MongoDB');
}

export function getDB() {
  if (!db) throw new Error('DB not connected. Call connectDB() first.');
  return db;
}