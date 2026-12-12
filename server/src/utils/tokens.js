// Login tokens (JWT). The same token is used for REST calls and for the Socket.io connection.
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

/** Creates a token that contains the user id and the user's token version */
export function signToken(user) {
  return jwt.sign({ ver: user.tokenVersion ?? 0 }, env.JWT_SECRET, {
    subject: String(user._id),
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

/** Returns the token payload, or throws if the token is fake or expired */
export function verifyToken(token) {
  return jwt.verify(token, env.JWT_SECRET);
}
