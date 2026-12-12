// Multer receives "multipart/form-data" uploads: one image (max 5 MB), kept in memory,
// then sent to Cloudinary by services/imageStorage.js.
import multer from 'multer';
import { AppError } from '../utils/AppError.js';

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export const singleImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5 },
  fileFilter(_req, file, callback) {
    if (ALLOWED.has(file.mimetype)) callback(null, true);
    else callback(new AppError(`"${file.originalname}" is not allowed. Send a JPG, PNG, WebP or GIF image.`, 400));
  },
}).single('image');
