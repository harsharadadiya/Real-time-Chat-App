import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { PUBLIC_USER_FIELDS, User } from '../models/User.js';
import { deleteImages } from '../services/imageStorage.js';
import { isOnline } from '../services/presence.js';
import { emitToConversation, leaveConversationRoom } from '../socket/index.js';
import { AppError } from '../utils/AppError.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/users?q=asha  – find people to chat with (by name or email), never yourself
export async function searchUsers(req, res) {
  const { q, limit } = req.validatedQuery;
  const filter = { _id: { $ne: req.user._id } };
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: pattern }, { email: pattern }];
  }
  const users = await User.find(filter).select(PUBLIC_USER_FIELDS).sort({ name: 1 }).limit(limit).lean();
  res.json({ users: users.map((u) => ({ ...u, online: isOnline(u._id) })) });
}

// PATCH /api/users/me  { name?, about? }
export async function updateMe(req, res) {
  const { name, about } = req.body;
  if (name !== undefined) req.user.name = name;
  if (about !== undefined) req.user.about = about;
  await req.user.save();
  res.json({ user: req.user });
}

// DELETE /api/users/me  { password }
// Deletes the account and its one-to-one chats, and removes it from groups.
export async function deleteMe(req, res) {
  const user = await User.findById(req.user._id).select('+password');
  if (!user || !(await user.comparePassword(req.body.password))) {
    throw new AppError('Password is not correct', 400, { errors: [{ field: 'password', message: 'Password is not correct' }] });
  }

  const conversations = await Conversation.find({ members: user._id });
  for (const conversation of conversations) {
    const remaining = conversation.members.filter((m) => !m.equals(user._id));
    if (!conversation.isGroup || remaining.length === 0) {
      const images = await Message.find({ conversation: conversation._id, type: 'image' }).select('image').lean();
      await deleteImages(images.map((m) => m.image));
      await Message.deleteMany({ conversation: conversation._id });
      await conversation.deleteOne();
      leaveConversationRoom(remaining.map(String), conversation._id);
    } else {
      conversation.members = remaining;
      conversation.admins = conversation.admins.filter((a) => !a.equals(user._id));
      if (conversation.admins.length === 0) conversation.admins = [remaining[0]]; // a group always keeps an admin
      conversation.unread.delete(String(user._id));
      conversation.lastRead.delete(String(user._id));
      await conversation.save();
      emitToConversation(conversation._id, 'conversation:updated', { conversationId: String(conversation._id) });
    }
  }

  await user.deleteOne();
  res.json({ message: 'Your account has been deleted' });
}
