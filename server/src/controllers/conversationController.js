// Conversations: one-to-one (module 2) and groups (module 5).
import { Conversation, directKeyFor } from '../models/Conversation.js';
import { User } from '../models/User.js';
import {
  createMessage,
  findMemberConversation,
  populateConversation,
  serializeConversation,
} from '../services/conversationService.js';
import { emitToConversation, emitToUsers, joinConversationRoom, leaveConversationRoom } from '../socket/index.js';
import { AppError } from '../utils/AppError.js';

/** Member ids as strings – works for plain ids and for populated user documents */
const ids = (list) => list.map((m) => String(m?._id ?? m));
const isAdmin = (conversation, userId) => conversation.admins.some((a) => a.equals(userId));

async function sendFull(res, status, conversationId, viewerId) {
  const conversation = await populateConversation(Conversation.findById(conversationId));
  res.status(status).json({ conversation: serializeConversation(conversation, viewerId) });
}

/** Tells every member's open tabs about a new or changed conversation */
async function broadcastConversation(conversationId, event, toUserIds) {
  const conversation = await populateConversation(Conversation.findById(conversationId));
  if (!conversation) return;
  const data = serializeConversation(conversation); // without unreadCount (it is personal)
  emitToUsers(toUserIds ?? ids(conversation.members), event, { conversation: data });
}

// GET /api/conversations – my chats, most recent first, with my unread count for each
export async function listConversations(req, res) {
  const conversations = await populateConversation(Conversation.find({ members: req.user._id }).sort({ lastMessageAt: -1 }).limit(200));
  res.json({ conversations: conversations.map((c) => serializeConversation(c, req.user._id)) });
}

// GET /api/conversations/:id
export async function getConversation(req, res) {
  const conversation = await findMemberConversation(req.params.id, req.user._id);
  await sendFull(res, 200, conversation._id, req.user._id);
}

/**
 * POST /api/conversations/direct  { userId }
 * FIND OR CREATE: reuse the existing one-to-one chat with this person, or create it.
 * The unique "directKey" index guarantees there is never more than one chat per pair.
 */
export async function findOrCreateDirect(req, res) {
  const me = req.user._id;
  const { userId } = req.body;
  if (String(userId) === String(me)) throw new AppError('You cannot start a chat with yourself', 400);
  if (!(await User.exists({ _id: userId }))) throw new AppError('User not found', 404);

  const directKey = directKeyFor(me, userId);
  let conversation = await Conversation.findOne({ directKey });
  let created = false;
  if (!conversation) {
    try {
      conversation = await Conversation.create({ isGroup: false, members: [me, userId], createdBy: me, directKey });
      created = true;
    } catch (error) {
      if (error.code !== 11000) throw error;
      conversation = await Conversation.findOne({ directKey }); // the other person created it at the same moment
    }
  }

  if (created) {
    joinConversationRoom(ids(conversation.members), conversation._id);
    await broadcastConversation(conversation._id, 'conversation:new');
  }
  await sendFull(res, created ? 201 : 200, conversation._id, me);
}

/* ===================== Groups (module 5) ===================== */

async function checkUsersExist(userIds) {
  const count = await User.countDocuments({ _id: { $in: userIds } });
  if (count !== userIds.length) throw new AppError('One or more of the chosen people do not exist', 400);
}

const namesOf = async (userIds) => (await User.find({ _id: { $in: userIds } }).select('name').lean()).map((u) => u.name);

// POST /api/conversations/group  { name, memberIds: [...] }
export async function createGroup(req, res) {
  const me = req.user._id;
  const memberIds = [...new Set(req.body.memberIds.map(String))].filter((id) => id !== String(me));
  if (memberIds.length < 2) throw new AppError('Add at least 2 other people (a group has 3 or more members)', 400);
  await checkUsersExist(memberIds);

  // Group rules: the creator is the admin; everyone can send messages
  const conversation = await Conversation.create({ isGroup: true, name: req.body.name, members: [me, ...memberIds], admins: [me], createdBy: me });
  joinConversationRoom(ids(conversation.members), conversation._id);
  await createMessage({ conversation, type: 'system', text: `${req.user.name} created the group "${conversation.name}"` });
  await broadcastConversation(conversation._id, 'conversation:new');
  await sendFull(res, 201, conversation._id, me);
}

async function findMyGroupAsAdmin(conversationId, userId) {
  const conversation = await findMemberConversation(conversationId, userId);
  if (!conversation.isGroup) throw new AppError('This is not a group chat', 400);
  if (!isAdmin(conversation, userId)) throw new AppError('Only group admins can do this', 403);
  return conversation;
}

// PATCH /api/conversations/:id  { name }  (admins)
export async function renameGroup(req, res) {
  const conversation = await findMyGroupAsAdmin(req.params.id, req.user._id);
  const oldName = conversation.name;
  conversation.name = req.body.name;
  await conversation.save();
  await createMessage({ conversation, type: 'system', text: `${req.user.name} renamed the group from "${oldName}" to "${conversation.name}"` });
  await broadcastConversation(conversation._id, 'conversation:updated');
  await sendFull(res, 200, conversation._id, req.user._id);
}

// POST /api/conversations/:id/members  { memberIds: [...] }  (admins can add members)
export async function addMembers(req, res) {
  const conversation = await findMyGroupAsAdmin(req.params.id, req.user._id);
  const current = new Set(ids(conversation.members));
  const newIds = [...new Set(req.body.memberIds.map(String))].filter((id) => !current.has(id));
  if (newIds.length === 0) throw new AppError('These people are already in the group', 400);
  await checkUsersExist(newIds);

  conversation.members.push(...newIds);
  await conversation.save();
  joinConversationRoom(newIds, conversation._id);

  await createMessage({ conversation, type: 'system', text: `${req.user.name} added ${(await namesOf(newIds)).join(', ')}` });
  await broadcastConversation(conversation._id, 'conversation:new', newIds);
  await broadcastConversation(conversation._id, 'conversation:updated', [...current]);
  await sendFull(res, 200, conversation._id, req.user._id);
}

// DELETE /api/conversations/:id/members/:userId
// Admins can remove anyone. Any member can remove themselves (= leave the group).
export async function removeMember(req, res) {
  const me = req.user._id;
  const conversation = await findMemberConversation(req.params.id, me);
  if (!conversation.isGroup) throw new AppError('This is not a group chat', 400);

  const targetId = req.params.userId;
  const leaving = String(targetId) === String(me);
  if (!leaving && !isAdmin(conversation, me)) throw new AppError('Only group admins can remove members', 403);
  if (!conversation.members.some((m) => m.equals(targetId))) throw new AppError('This person is not in the group', 404);

  conversation.members = conversation.members.filter((m) => !m.equals(targetId));
  conversation.admins = conversation.admins.filter((a) => !a.equals(targetId));
  conversation.unread.delete(String(targetId));
  conversation.lastRead.delete(String(targetId));
  leaveConversationRoom([String(targetId)], conversation._id);
  emitToUsers([String(targetId)], 'conversation:removed', { conversationId: String(conversation._id) });

  if (conversation.members.length === 0) {
    await conversation.deleteOne(); // nobody left
    res.json({ message: 'You left the group' });
    return;
  }
  // A group always keeps at least one admin: promote the longest-standing member
  if (conversation.admins.length === 0) conversation.admins = [conversation.members[0]];
  await conversation.save();

  const [targetName] = await namesOf([targetId]);
  await createMessage({ conversation, type: 'system', text: leaving ? `${req.user.name} left` : `${req.user.name} removed ${targetName ?? 'a member'}` });
  await broadcastConversation(conversation._id, 'conversation:updated');
  res.json({ message: leaving ? 'You left the group' : 'Member removed' });
}

/* ===================== Read state (module 4) ===================== */

// POST /api/conversations/:id/read – I opened the chat: my unread count goes back to 0
export async function markAsRead(req, res) {
  const me = String(req.user._id);
  const conversation = await findMemberConversation(req.params.id, me);
  const readAt = new Date();
  await Conversation.updateOne({ _id: conversation._id }, { $set: { [`unread.${me}`]: 0, [`lastRead.${me}`]: readAt } });
  // Everyone in the chat learns that I have read it ("Seen"), and my other tabs clear the badge
  emitToConversation(conversation._id, 'conversation:read', { conversationId: String(conversation._id), userId: me, readAt });
  res.json({ conversationId: conversation._id, unreadCount: 0, readAt });
}
