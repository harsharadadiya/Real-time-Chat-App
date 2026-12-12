// Entry point: connect to MongoDB, create the HTTP server, attach Socket.io, start listening.
import http from 'node:http';
import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { Conversation } from './models/Conversation.js';
import { Message } from './models/Message.js';
import { User } from './models/User.js';
import { closeSocket, initSocket } from './socket/index.js';

await connectDB();
// Make sure every index exists (e.g. "one chat per pair of users", message history)
await Promise.all([User.syncIndexes(), Conversation.syncIndexes(), Message.syncIndexes()]);

const app = createApp();
const server = http.createServer(app); // Express and Socket.io share ONE server and port
initSocket(server);

server.listen(env.PORT, () => {
  console.log(`🖼️  Images: ${env.storageDriver === 'cloudinary' ? 'Cloudinary' : 'local uploads folder (development only)'}`);
  if (env.isProduction && env.storageDriver === 'local') {
    console.warn('⚠️  CLOUDINARY_URL is not set: images are saved on this server\'s disk and are lost when Render restarts. Add CLOUDINARY_URL.');
  }
  console.log(`🚀 Relay API + Socket.io running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`\n${signal} received – shutting down…`);
  await closeSocket();
  server.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => console.error('💥 Unhandled promise rejection:', reason));
