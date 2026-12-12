import { Router } from 'express';
import {
  addMembers,
  createGroup,
  findOrCreateDirect,
  getConversation,
  listConversations,
  markAsRead,
  removeMember,
  renameGroup,
} from '../controllers/conversationController.js';
import { getMessages, sendImage, sendMessage } from '../controllers/messageController.js';
import { requireAuth } from '../middleware/auth.js';
import { messageLimiter, uploadLimiter } from '../middleware/rateLimiters.js';
import { singleImageUpload } from '../middleware/upload.js';
import { validateBody, validateIds, validateQuery } from '../middleware/validate.js';
import {
  addMembersSchema,
  createGroupSchema,
  directChatSchema,
  messageHistorySchema,
  renameGroupSchema,
  sendMessageSchema,
} from '../validators/schemas.js';

const router = Router();

router.use(requireAuth); // every conversation route needs a login

// Conversations
router.get('/', listConversations);
router.post('/direct', validateBody(directChatSchema), findOrCreateDirect);
router.post('/group', validateBody(createGroupSchema), createGroup);
router.get('/:id', validateIds(), getConversation);
router.patch('/:id', validateIds(), validateBody(renameGroupSchema), renameGroup);
router.post('/:id/members', validateIds(), validateBody(addMembersSchema), addMembers);
router.delete('/:id/members/:userId', validateIds('id', 'userId'), removeMember);
router.post('/:id/read', validateIds(), markAsRead);

// Messages
router.get('/:id/messages', validateIds(), validateQuery(messageHistorySchema), getMessages);
router.post('/:id/messages', validateIds(), messageLimiter, validateBody(sendMessageSchema), sendMessage);
router.post('/:id/images', validateIds(), uploadLimiter, singleImageUpload, sendImage);

export default router;
