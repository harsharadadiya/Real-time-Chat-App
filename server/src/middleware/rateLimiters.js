// Rate limits slow down password guessing and message spam.
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { env } from '../config/env.js';

const minutes = (n) => n * 60 * 1000;
// Generous limits in development so testing is never blocked
const pick = (production, development) => (env.isProduction ? production : development);
const common = { standardHeaders: 'draft-8', legacyHeaders: false };

export const apiLimiter = rateLimit({
  ...common,
  windowMs: minutes(15),
  limit: pick(1500, 10000),
  message: { message: 'Too many requests. Please slow down and try again in a few minutes.' },
});

export const authLimiter = rateLimit({
  ...common,
  windowMs: minutes(15),
  limit: pick(20, 500),
  message: { message: 'Too many attempts. Please wait 15 minutes and try again.' },
});

/** Sending messages: 60 per minute per user is far more than a person can type */
export const messageLimiter = rateLimit({
  ...common,
  windowMs: minutes(1),
  limit: pick(60, 1000),
  keyGenerator: (req) => (req.user ? `user:${req.user._id}` : ipKeyGenerator(req.ip)),
  message: { message: 'You are sending messages too fast. Please wait a moment.' },
});

export const uploadLimiter = rateLimit({
  ...common,
  windowMs: minutes(10),
  limit: pick(30, 500),
  keyGenerator: (req) => (req.user ? `user:${req.user._id}` : ipKeyGenerator(req.ip)),
  message: { message: 'Too many images. Please wait a few minutes.' },
});
