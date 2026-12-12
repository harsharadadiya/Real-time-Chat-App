/**
 * SOCKET.IO – the real-time part (modules 3 and 4).
 *
 *  • Authenticated sockets: the browser connects with its login token; we verify it before accepting.
 *  • Rooms: every user joins "user:<id>" (all their tabs) and "conv:<id>" for each of their conversations.
 *  • Save and emit: messages are saved by the REST API first, then broadcast to the conversation room
 *    (see services/conversationService.js → createMessage).
 *  • Presence: online/offline + "last seen".
 *  • Typing: short-lived "typing" events, never stored in the database.
 *
 * Events the SERVER sends:  message:new, conversation:new, conversation:updated, conversation:removed,
 *                           conversation:read, typing, presence:init, presence:update
 * Events the BROWSER sends: typing:start, typing:stop
 */
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { userFromToken } from '../middleware/auth.js';
import { Conversation } from '../models/Conversation.js';
import { User } from '../models/User.js';
import { addSocket, onlineAmong, removeSocket } from '../services/presence.js';
import { typingEventSchema } from '../validators/schemas.js';

let io = null;

export const userRoom = (userId) => `user:${userId}`;
export const conversationRoom = (conversationId) => `conv:${conversationId}`;

/** Wait a moment before showing "offline", so a page refresh does not flash offline → online */
const OFFLINE_GRACE_MS = 3000;
const pendingOffline = new Map(); // userId -> timer

async function conversationIdsOf(userId) {
  const conversations = await Conversation.find({ members: userId }).select('_id members').lean();
  return {
    rooms: conversations.map((c) => conversationRoom(c._id)),
    contactIds: [...new Set(conversations.flatMap((c) => c.members.map(String)))].filter((id) => id !== String(userId)),
  };
}

export function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, !origin || env.CLIENT_URLS.includes(origin)),
      credentials: false,
    },
    // Heartbeat: a tab that vanished without saying goodbye (laptop closed, network lost)
    // is noticed within about 15 seconds, so the green "online" dot does not stay on too long.
    pingInterval: 10_000,
    pingTimeout: 5_000,
    maxHttpBufferSize: 1e5, // 100 KB – messages and images go through the REST API, not the socket
  });

  // ---------- 1. Authenticated sockets: verify the token before the connection is accepted ----------
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers.authorization?.replace(/^Bearer /, '');
      if (!token) return next(new Error('UNAUTHORIZED: please log in'));
      const user = await userFromToken(token);
      socket.data.user = { id: String(user._id), name: user.name };
      next();
    } catch {
      next(new Error('UNAUTHORIZED: your session is not valid'));
    }
  });

  io.on('connection', async (socket) => {
    const { id: userId, name } = socket.data.user;

    // ---------- 2. Rooms: personal room + one room per conversation ----------
    socket.join(userRoom(userId));
    const { rooms, contactIds } = await conversationIdsOf(userId);
    if (rooms.length) socket.join(rooms);

    // ---------- 3. Presence ----------
    clearTimeout(pendingOffline.get(userId));
    pendingOffline.delete(userId);
    const cameOnline = addSocket(userId, socket.id);
    if (cameOnline && rooms.length) socket.to(rooms).emit('presence:update', { userId, online: true });
    // Tell this browser which of its contacts are online right now
    socket.emit('presence:init', { online: onlineAmong(contactIds) });

    // ---------- 4. Typing indicator ----------
    const relayTyping = (isTyping) => (payload) => {
      const parsed = typingEventSchema.safeParse(payload);
      if (!parsed.success) return;
      const room = conversationRoom(parsed.data.conversationId);
      if (!socket.rooms.has(room)) return; // only members are in the room
      socket.to(room).emit('typing', { conversationId: parsed.data.conversationId, userId, name, isTyping });
    };
    socket.on('typing:start', relayTyping(true));
    socket.on('typing:stop', relayTyping(false));

    // ---------- 5. Disconnect: maybe offline ----------
    socket.on('disconnect', () => {
      // Stop any "typing…" this tab was showing
      for (const room of socket.rooms) {
        if (room.startsWith('conv:')) socket.to(room).emit('typing', { conversationId: room.slice(5), userId, name, isTyping: false });
      }
      if (!removeSocket(userId, socket.id)) return; // other tabs still open
      const timer = setTimeout(async () => {
        pendingOffline.delete(userId);
        const lastSeen = new Date();
        await User.updateOne({ _id: userId }, { lastSeen }).catch(() => undefined);
        const latest = await conversationIdsOf(userId).catch(() => ({ rooms: [] }));
        if (latest.rooms.length) io.to(latest.rooms).emit('presence:update', { userId, online: false, lastSeen });
      }, OFFLINE_GRACE_MS);
      pendingOffline.set(userId, timer);
    });
  });

  return io;
}

/* ---------- Helpers used by the REST controllers ---------- */

export function emitToConversation(conversationId, event, payload) {
  io?.to(conversationRoom(conversationId)).emit(event, payload);
}

export function emitToUsers(userIds, event, payload) {
  const rooms = userIds.map((id) => userRoom(id));
  if (rooms.length) io?.to(rooms).emit(event, payload);
}

/** Make every open tab of these users join (or leave) a conversation room */
export function joinConversationRoom(userIds, conversationId) {
  if (userIds.length) io?.in(userIds.map((id) => userRoom(id))).socketsJoin(conversationRoom(conversationId));
}
export function leaveConversationRoom(userIds, conversationId) {
  if (userIds.length) io?.in(userIds.map((id) => userRoom(id))).socketsLeave(conversationRoom(conversationId));
}

export async function closeSocket() {
  await io?.close();
}
