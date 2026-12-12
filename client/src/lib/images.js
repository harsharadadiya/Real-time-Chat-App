import { SERVER_URL } from './api';

/**
 * Returns a usable image address.
 *  • Cloudinary: ask for a resized copy on the fly (w_800) so phones download small files.
 *  • Local development files (/uploads/...) are served by the API server.
 */
export function imageUrl(url, width) {
  if (!url) return '';
  if (url.startsWith('/')) return `${SERVER_URL}${url}`;
  if (width && url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', `/upload/c_limit,w_${width},q_auto,f_auto/`);
  }
  return url;
}
