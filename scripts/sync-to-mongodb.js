import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config();

const SOURCE_FILE = path.resolve(process.cwd(), 'backend', 'data', 'attendance-db.json');
const RUNTIME_FILE = path.resolve(process.cwd(), 'data', 'attendance-db.json');

async function run() {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes('127.0.0.1') || uri.includes('localhost')) {
    console.error('[MongoDB Sync] MONGODB_URI is not configured with a remote MongoDB Atlas URI.');
    process.exit(1);
  }

  if (!fs.existsSync(SOURCE_FILE)) {
    console.error('[MongoDB Sync] Source backend/data/attendance-db.json not found.');
    process.exit(1);
  }

  const sourceData = JSON.parse(fs.readFileSync(SOURCE_FILE, 'utf-8'));

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
  });

  const db = mongoose.connection.db;

  // Keep existing Class Monitor login info from MongoDB if present (deduplicated)
  const existingMonitors = await db.collection('users').find({ role: 'CLASS_MONITOR' }).toArray();
  const existingMonitor = existingMonitors[0]
    ? (({ _id, ...rest }) => rest)(existingMonitors[0])
    : null;

  const sourceMonitor = (sourceData.users || []).find((u) => u.role === 'CLASS_MONITOR');
  const finalMonitor = existingMonitor || sourceMonitor;

  const currentStudents = (sourceData.users || []).filter((u) => u.role !== 'CLASS_MONITOR');
  const finalUsers = finalMonitor ? [finalMonitor, ...currentStudents] : currentStudents;

  const cleanPayload = {
    users: finalUsers,
    semesters: sourceData.semesters || [],
    subjects: sourceData.subjects || [],
    enrollments: sourceData.enrollments || [],
    sessions: sourceData.sessions || [],
    attendanceRecords: sourceData.attendanceRecords || [],
    auditLogs: [],
    otps: [],
    bootstrapInitialized: true,
  };

  // Drop or clear any legacy collections so no mismatched old data remains in MongoDB
  const collections = [
    { name: 'users', items: cleanPayload.users },
    { name: 'semesters', items: cleanPayload.semesters },
    { name: 'subjects', items: cleanPayload.subjects },
    { name: 'enrollments', items: cleanPayload.enrollments },
    { name: 'sessions', items: cleanPayload.sessions },
    { name: 'attendanceRecords', items: cleanPayload.attendanceRecords },
    { name: 'auditLogs', items: cleanPayload.auditLogs },
    { name: 'otps', items: cleanPayload.otps },
  ];

  const allColls = await db.listCollections().toArray();
  const knownNames = new Set(collections.map((c) => c.name));
  for (const c of allColls) {
    if (!knownNames.has(c.name)) {
      await db.collection(c.name).drop().catch(async () => {
        await db.collection(c.name).deleteMany({});
      });
      console.log(`[MongoDB Sync] Removed old collection: ${c.name}`);
    }
  }

  for (const { name, items } of collections) {
    const coll = db.collection(name);
    await coll.deleteMany({});
    if (items.length > 0) {
      const cleanItems = items.map(({ _id, ...rest }) => rest);
      await coll.insertMany(cleanItems);
    }
    console.log(`[MongoDB Sync] Synced ${items.length} document(s) into ${name}`);
  }

  // Keep local data/attendance-db.json and backend/data/attendance-db.json in sync with MongoDB
  fs.writeFileSync(RUNTIME_FILE, JSON.stringify(cleanPayload, null, 2), 'utf-8');
  fs.writeFileSync(SOURCE_FILE, JSON.stringify(cleanPayload, null, 2), 'utf-8');

  await mongoose.disconnect();
  console.log('[MongoDB Sync] Completed successfully.');
}

run().catch((err) => {
  console.error('[MongoDB Sync] Error:', err.message);
  process.exit(1);
});
