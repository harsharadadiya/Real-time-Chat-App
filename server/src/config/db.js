// Connects to MongoDB (Atlas or local) with Mongoose.
import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDB() {
  mongoose.set('strictQuery', true);

  mongoose.connection.on('disconnected', () => console.warn('⚠️  MongoDB disconnected – retrying…'));
  mongoose.connection.on('reconnected', () => console.log('🔁 MongoDB reconnected'));

  try {
    const conn = await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 15_000, maxPoolSize: 20 });
    console.log(`✅ MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  } catch (error) {
    console.error('\n❌ Could not connect to MongoDB.');
    console.error(`   Reason: ${error.message}`);
    console.error('   Check MONGODB_URI in server/.env, your Atlas password, and Network Access (IP allow list).\n');
    process.exit(1);
  }
}

export async function disconnectDB() {
  mongoose.connection.removeAllListeners('disconnected');
  await mongoose.connection.close();
}

export const isDbConnected = () => mongoose.connection.readyState === 1;
