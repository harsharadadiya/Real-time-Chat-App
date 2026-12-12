// Protects API routes: the request must carry a valid login token.
//   Authorization: Bearer <token>
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { verifyToken } from '../utils/tokens.js';

/** Checks a token and returns the user it belongs to (used by REST and by Socket.io) */
export async function userFromToken(token) {
  const payload = verifyToken(token); // throws for fake or expired tokens
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user) throw new AppError('This account no longer exists', 401);
  if ((payload.ver ?? 0) !== (user.tokenVersion ?? 0)) throw new AppError('Your session has ended. Please log in again.', 401);
  return user;
}

export async function requireAuth(req, _res, next) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new AppError('Please log in to continue', 401);
  req.user = await userFromToken(token);
  next();
}
