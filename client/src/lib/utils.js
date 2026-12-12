import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Combines class names and resolves Tailwind conflicts: cn('px-2', big && 'px-4') -> 'px-4' */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/** Short random id used for "draft" messages before the server saves them */
export const tempId = () => `tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
