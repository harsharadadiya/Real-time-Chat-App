import mongoose from 'mongoose';

/**
 * A conversation is a list of members: exactly two (one-to-one) or many (group).
 *
 *  • directKey – only for one-to-one chats: the two user ids, sorted and joined ("id1_id2").
 *    It is UNIQUE, so the same two people can never end up with two separate chats,
 *    even if both click "Message" at the same moment ("find or create").
 *  • unread – per member, how many messages they have not read yet: { "<userId>": 3 }
 *  • lastRead – per member, when they last opened the chat (used for "Seen")
 */
const conversationSchema = new mongoose.Schema(
  {
    isGroup: { type: Boolean, default: false },
    name: { type: String, trim: true, maxlength: 60 }, // groups only
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }],
    admins: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], // groups only
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    directKey: { type: String },
    lastMessage: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
    lastMessageAt: { type: Date, default: Date.now },
    unread: { type: Map, of: Number, default: {} },
    lastRead: { type: Map, of: Date, default: {} },
  },
  { timestamps: true }
);

// "My chats, newest first" is the most common query
conversationSchema.index({ members: 1, lastMessageAt: -1 });
// One-to-one chats are unique per pair of users (groups have no directKey, so they are skipped)
conversationSchema.index({ directKey: 1 }, { unique: true, partialFilterExpression: { directKey: { $type: 'string' } } });

export const directKeyFor = (a, b) => [String(a), String(b)].sort().join('_');

conversationSchema.set('toJSON', { versionKey: false, flattenMaps: true });

export const Conversation = mongoose.model('Conversation', conversationSchema);
