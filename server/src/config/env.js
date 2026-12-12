// Reads settings from .env and checks them with Zod.
// If something important is missing or wrong, the server stops with a clear message.
import 'dotenv/config';
import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(5000),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required (your MongoDB Atlas connection string)'),
    JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters (32+ in production)'),
    JWT_EXPIRES_IN: z.string().default('7d'),
    CLIENT_URL: z.string().default('http://localhost:5173'),
    CLOUDINARY_URL: z
      .string()
      .optional()
      .default('')
      .refine((v) => v === '' || v.startsWith('cloudinary://'), 'CLOUDINARY_URL must start with cloudinary://'),
    CLOUDINARY_FOLDER: z.string().default('relay-chat'),
    // Advanced: only for pointing Cloudinary at a test server
    CLOUDINARY_UPLOAD_PREFIX: z.string().optional().default(''),
  })
  .superRefine((value, ctx) => {
    if (value.NODE_ENV === 'production' && value.JWT_SECRET.length < 32) {
      ctx.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'Use at least 32 characters in production' });
    }
  });

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('\n❌ Invalid environment settings:');
  for (const issue of parsed.error.issues) console.error(`   • ${issue.path.join('.')}: ${issue.message}`);
  console.error('\n   Copy server/.env.example to server/.env and fill in the values.\n');
  process.exit(1);
}

const data = parsed.data;

export const env = {
  ...data,
  CLIENT_URLS: data.CLIENT_URL.split(',')
    .map((url) => url.trim().replace(/\/$/, ''))
    .filter(Boolean),
  isProduction: data.NODE_ENV === 'production',
  storageDriver: data.CLOUDINARY_URL ? 'cloudinary' : 'local',
};
