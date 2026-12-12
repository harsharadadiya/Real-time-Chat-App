// Shared conversation logic: loading with permission checks, shaping data for the browser,
// and "save and emit" for new messages.
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { PUBLIC_USER_FIELDS } from '../models/User.js';
import { emitToConversation } from '../socket/index.js';
import { AppError } from '../utils/AppError.js';
import { isOnline } from './presence.js';

export const SENDER_FIELDS = 'name avatarColor';

/** Finds a conversation the user belongs to. Non-members get 404 (we do not reveal that it exists). */
export async function findMemberConversation(conversationId, userId) {
  const conversation = await Conversation.findOne({ _id: conversationId, members: userId });
  if (!conversation) throw new AppError('Conversation not found', 404);
  return conversation;
}

export const populateConversation = (query) =>
  query.populate('members', PUBLIC_USER_FIELDS).populate({ path: 'lastMessage', populate: { path: 'sender', select: SENDER_FIELDS } });

/** The shape the browser receives. unreadCount is personal, so it depends on who is asking. */
export function serializeConversation(conversation, viewerId) {
  const c = conversation.toJSON();
  const unread = c.unread ?? {};
  return {
    _id: c._id,
    isGroup: c.isGroup,
    name: c.name ?? null,
    members: (c.members ?? []).map((m) => (typeof m === 'object' && m.name ? { ...m, online: isOnline(m._id) } : m)),
    admins: c.admins ?? [],
    createdBy: c.createdBy,
    lastMessage: c.lastMessage ?? null,
    lastMessageAt: c.lastMessageAt,
    lastRead: c.lastRead ?? {},
    unreadCount: viewerId ? (unread[String(viewerId)] ?? 0) : undefined,
    createdAt: c.createdAt,
  };
}

/**
 * SAVE AND EMIT (module 3):
 *  1. save the message in MongoDB
 *  2. update the conversation (last message, unread counts for everyone except the sender)
 *  3. broadcast it to everyone in the conversation room – instantly, in every open tab
 */
export async function createMessage({ conversation, senderId = null, type = 'text', text = '', image, clientId }) {
  const message = await Message.create({ conversation: conversation._id, sender: senderId, type, text, image });

  const inc = {};
  if (type !== 'system') {
    for (const memberId of conversation.members) {
      if (String(memberId) !== String(senderId)) inc[`unread.${memberId}`] = 1;
    }
  }
  const set = { lastMessage: message._id, lastMessageAt: message.createdAt };
  if (senderId) {
    // Sending a message also means you have read the chat up to now
    set[`unread.${senderId}`] = 0;
    set[`lastRead.${senderId}`] = message.createdAt;
  }
  await Conversation.updateOne({ _id: conversation._id }, { $set: set, ...(Object.keys(inc).length && { $inc: inc }) });

  await message.populate('sender', SENDER_FIELDS);
  const payload = message.toJSON();
  emitToConversation(conversation._id, 'message:new', { message: payload, conversationId: String(conversation._id), clientId });
  return payload;
}
