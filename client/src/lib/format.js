import { format, isThisWeek, isToday, isYesterday } from 'date-fns';

export const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || '?';

/** Time under a message: "4:05 PM" */
export const messageTime = (date) => format(new Date(date), 'h:mm a');

/** Time in the chat list: today "4:05 PM", "Yesterday", "Mon", or "12/03/26" */
export function listTime(date) {
  const d = new Date(date);
  if (isToday(d)) return format(d, 'h:mm a');
  if (isYesterday(d)) return 'Yesterday';
  if (isThisWeek(d, { weekStartsOn: 1 })) return format(d, 'EEE');
  return format(d, 'dd/MM/yy');
}

/** Divider between days in a chat: "Today", "Yesterday", "Monday, 8 December" */
export function dayLabel(date) {
  const d = new Date(date);
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'EEEE, d MMMM yyyy');
}

/** "last seen today at 4:05 PM" */
export function lastSeenLabel(date) {
  if (!date) return 'offline';
  const d = new Date(date);
  if (isToday(d)) return `last seen today at ${format(d, 'h:mm a')}`;
  if (isYesterday(d)) return `last seen yesterday at ${format(d, 'h:mm a')}`;
  return `last seen ${format(d, 'd MMM')} at ${format(d, 'h:mm a')}`;
}

export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
