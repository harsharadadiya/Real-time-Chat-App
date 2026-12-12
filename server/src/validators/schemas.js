// All validation rules in one place (Zod). The frontend forms use the same rules.
import { z } from 'zod';

const text = (label) => z.string({ message: `${label} is required` });
const objectId = z.string({ message: 'Id is required' }).regex(/^[a-f\d]{24}$/i, 'Invalid id');

const name = text('Name').trim().min(2, 'Name must be at least 2 characters').max(50, 'Name is too long');
const email = text('Email').trim().toLowerCase().email('Enter a valid email address').max(120);
const password = text('Password')
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

/* ---------- Module 1: auth ---------- */
export const registerSchema = z.object({ name, email, password });
export const loginSchema = z.object({ email, password: text('Password').min(1, 'Password is required').max(72) });

/* ---------- Users ---------- */
export const userSearchSchema = z.object({
  q: z.string().trim().max(60).optional().default(''),
  limit: z.coerce.number().int().min(1).max(30).default(15),
});
export const updateProfileSchema = z
  .object({ name: name.optional(), about: z.string().trim().max(140, 'Keep it under 140 characters').optional() })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export const deleteAccountSchema = z.object({ password: text('Password').min(1, 'Password is required') });

/* ---------- Module 2: conversations & messages ---------- */
export const directChatSchema = z.object({ userId: objectId });

export const messageHistorySchema = z.object({
  before: objectId.optional(), // load messages older than this message id
  limit: z.coerce.number().int().min(1).max(50).default(30),
});

export const sendMessageSchema = z.object({
  text: text('Message').trim().min(1, 'Message cannot be empty').max(2000, 'Message is too long (2000 characters max)'),
  // Temporary id made by the browser, sent back with the saved message so the sender's screen can replace its draft
  clientId: z.string().max(64).optional(),
});

export const imageCaptionSchema = z.object({
  text: z.string().trim().max(2000, 'Caption is too long').optional().default(''),
  clientId: z.string().max(64).optional(),
});

/* ---------- Module 5: groups ---------- */
const memberIds = z.array(objectId).max(100, 'Too many members');

export const createGroupSchema = z.object({
  name: text('Group name').trim().min(2, 'Group name must be at least 2 characters').max(60),
  memberIds: memberIds.min(2, 'Add at least 2 other people (a group has 3 or more members)'),
});
export const renameGroupSchema = z.object({ name: text('Group name').trim().min(2, 'Group name must be at least 2 characters').max(60) });
export const addMembersSchema = z.object({ memberIds: memberIds.min(1, 'Choose at least one person') });

/* ---------- Socket.io event payloads ---------- */
export const typingEventSchema = z.object({ conversationId: objectId });
