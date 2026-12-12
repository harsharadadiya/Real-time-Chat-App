/**
 * PRESENCE – who is online right now.
 * One user can have several tabs or devices open, so we count their open sockets.
 * A user is "online" while they have at least one connected socket.
 *
 * Note: this lives in memory, which is perfect for one server. If you ever run several
 * API servers, use the Socket.io Redis adapter and keep this in Redis instead.
 */
const socketsByUser = new Map(); // userId -> Set of socket ids

/** Returns true when this is the user's first open socket (they just came online) */
export function addSocket(userId, socketId) {
  const set = socketsByUser.get(userId) ?? new Set();
  const cameOnline = set.size === 0;
  set.add(socketId);
  socketsByUser.set(userId, set);
  return cameOnline;
}

/** Returns true when the user has no sockets left (they just went offline) */
export function removeSocket(userId, socketId) {
  const set = socketsByUser.get(userId);
  if (!set) return true;
  set.delete(socketId);
  if (set.size === 0) {
    socketsByUser.delete(userId);
    return true;
  }
  return false;
}

export const isOnline = (userId) => socketsByUser.has(String(userId));

export const onlineAmong = (userIds) => userIds.map(String).filter((id) => socketsByUser.has(id));
