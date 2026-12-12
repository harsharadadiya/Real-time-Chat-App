// Messages: history with pagination (module 2), sending (module 2 + 3), images (module 5).
import { Message } from '../models/Message.js';
import { createMessage, findMemberConversation, SENDER_FIELDS } from '../services/conversationService.js';
import { saveImage } from '../services/imageStorage.js';
import { AppError } from '../utils/AppError.js';
import { parseOrThrow } from '../middleware/validate.js';
import { imageCaptionSchema } from '../validators/schemas.js';

/**
 * GET /api/conversations/:id/messages?limit=30&before=<messageId>
 * MESSAGE HISTORY with "cursor" pagination:
 *  • first call: the newest 30 messages
 *  • scroll up: ask for the 30 messages before the oldest one you have (before=<its id>)
 * Messages come back oldest → newest, ready to show. hasMore tells you if older ones exist.
 */
export async function getMessages(req, res) {
  const conversation = await findMemberConversation(req.params.id, req.user._id);
  const { before, limit } = req.validatedQuery;

  const filter = { conversation: conversation._id, ...(before && { _id: { $lt: before } }) };
  const page = await Message.find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1) // one extra tells us whether there are more
    .populate('sender', SENDER_FIELDS)
    .lean();

  const hasMore = page.length > limit;
  const messages = page.slice(0, limit).reverse();
  res.json({ messages, hasMore, nextCursor: hasMore ? String(messages[0]._id) : null });
}

// POST /api/conversations/:id/messages  { text, clientId? }
export async function sendMessage(req, res) {
  const conversation = await findMemberConversation(req.params.id, req.user._id);
  const message = await createMessage({ conversation, senderId: req.user._id, type: 'text', text: req.body.text, clientId: req.body.clientId });
  res.status(201).json({ message, clientId: req.body.clientId });
}

// POST /api/conversations/:id/images  (multipart/form-data: "image" file + optional "text" caption)
export async function sendImage(req, res) {
  const conversation = await findMemberConversation(req.params.id, req.user._id);
  if (!req.file) throw new AppError('Choose an image to send (form field "image")', 400, { errors: [{ field: 'image', message: 'Choose an image' }] });
  const { text, clientId } = parseOrThrow(imageCaptionSchema, req.body ?? {});

  const image = await saveImage(req.file); // Multer gave us the file in memory → Cloudinary
  const message = await createMessage({ conversation, senderId: req.user._id, type: 'image', text, image, clientId });
  res.status(201).json({ message, clientId });
}
