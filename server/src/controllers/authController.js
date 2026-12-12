import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { signToken } from '../utils/tokens.js';

// POST /api/auth/register  { name, email, password }
export async function register(req, res) {
  const { name, email, password } = req.body;

  if (await User.exists({ email })) throw new AppError('An account with this email already exists', 409);

  const user = await User.create({ name, email, password }); // the password is hashed in the model
  res.status(201).json({ token: signToken(user), user });
}

// POST /api/auth/login  { email, password }
export async function login(req, res) {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password +tokenVersion');
  // Same message for "unknown email" and "wrong password" so nobody can discover accounts
  if (!user || !(await user.comparePassword(password))) throw new AppError('Invalid email or password', 401);

  res.json({ token: signToken(user), user });
}

// GET /api/auth/me  (protected) – who am I?
export async function me(req, res) {
  res.json({ user: req.user });
}
