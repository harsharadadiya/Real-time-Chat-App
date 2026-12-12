// Image storage for shared photos.
//  • Cloudinary when CLOUDINARY_URL is set – use this in production.
//  • Local folder "server/uploads" otherwise – only for local development
//    (hosts like Render delete local files on every deploy).
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

if (env.storageDriver === 'cloudinary') {
  // The SDK reads CLOUDINARY_URL from the environment by itself
  cloudinary.config({ secure: true, ...(env.CLOUDINARY_UPLOAD_PREFIX && { upload_prefix: env.CLOUDINARY_UPLOAD_PREFIX }) });
}

/** Checks the real file content ("magic bytes"), so a renamed text file is rejected */
export function detectImage(buffer) {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.length > 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (buffer.length > 6 && /^GIF8[79]a$/.test(buffer.toString('ascii', 0, 6))) return 'gif';
  return null;
}

/** Reads width and height from PNG / GIF / JPEG / WebP headers (for local files) */
function imageSize(buffer, kind) {
  try {
    if (kind === 'png') return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
    if (kind === 'gif') return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
    if (kind === 'webp') {
      const chunk = buffer.toString('ascii', 12, 16);
      if (chunk === 'VP8X') return { width: 1 + buffer.readUIntLE(24, 3), height: 1 + buffer.readUIntLE(27, 3) };
      if (chunk === 'VP8 ') return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
      if (chunk === 'VP8L') {
        const b = buffer.readUInt32LE(21);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
    }
    if (kind === 'jpg') {
      let offset = 2;
      while (offset < buffer.length) {
        const marker = buffer[offset + 1];
        const length = buffer.readUInt16BE(offset + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
        }
        offset += 2 + length;
      }
    }
  } catch {
    /* unknown size is fine */
  }
  return { width: undefined, height: undefined };
}

function uploadToCloudinary(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: env.CLOUDINARY_FOLDER,
        resource_type: 'image',
        // Store at most 1600 px wide/high, with automatic quality – faster to load on phones
        transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }],
      },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    stream.end(buffer);
  });
}

/** Saves one uploaded image and returns { url, publicId, width, height, provider } */
export async function saveImage(file) {
  const kind = detectImage(file.buffer);
  if (!kind) throw new AppError(`"${file.originalname}" is not a valid JPG, PNG, WebP or GIF image`, 400);

  if (env.storageDriver === 'cloudinary') {
    try {
      const result = await uploadToCloudinary(file.buffer);
      return { url: result.secure_url, publicId: result.public_id, width: result.width, height: result.height, provider: 'cloudinary' };
    } catch (error) {
      console.error('Cloudinary upload failed:', error.message ?? error);
      throw new AppError(
        error.http_code === 401 ? 'Image upload failed: Cloudinary rejected the API key. Check CLOUDINARY_URL.' : 'Image upload failed. Please try again.',
        502
      );
    }
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const fileName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${kind}`;
  await fs.writeFile(path.join(UPLOAD_DIR, fileName), file.buffer);
  return { url: `/uploads/${fileName}`, publicId: fileName, ...imageSize(file.buffer, kind), provider: 'local' };
}

/** Deletes images (best effort, never throws) */
export async function deleteImages(images) {
  await Promise.all(
    images.map(async (image) => {
      try {
        if (image.provider === 'cloudinary') await cloudinary.uploader.destroy(image.publicId);
        else await fs.rm(path.join(UPLOAD_DIR, path.basename(image.publicId)), { force: true });
      } catch (error) {
        console.warn(`Could not delete image ${image.publicId}: ${error.message}`);
      }
    })
  );
}
