// Helpers to show a conversation from MY point of view.

const idOf = (x) => (x && typeof x === 'object' ? x._id : x);

/** In a one-to-one chat: the other person */
export const otherMember = (conversation, myId) => conversation?.members?.find((m) => idOf(m) !== myId) ?? null;

/** Title: the group name, or the other person's name */
export function conversationTitle(conversation, myId) {
  if (!conversation) return '';
  if (conversation.isGroup) return conversation.name || 'Group';
  return otherMember(conversation, myId)?.name ?? 'Deleted user';
}

const GROUP_COLORS = ['#0f9d8a', '#b4338a', '#2f7de1', '#d18b00', '#8a5cf5', '#e2572b'];
/** Groups get a stable color from their id */
export function groupColor(id = '') {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return GROUP_COLORS[hash % GROUP_COLORS.length];
}

/** One-line preview under the chat name: "You: See you!" / "📷 Photo" / "Asha: hi" */
export function previewText(conversation, myId) {
  const m = conversation.lastMessage;
  if (!m) return conversation.isGroup ? 'Group created' : 'Say hello 👋';
  if (m.type === 'system') return m.text;
  const body = m.type === 'image' ? `📷 ${m.text || 'Photo'}` : m.text;
  const senderId = idOf(m.sender);
  if (senderId === myId) return `You: ${body}`;
  if (conversation.isGroup) return `${m.sender?.name?.split(' ')[0] ?? 'Someone'}: ${body}`;
  return body;
}

export const isAdmin = (conversation, userId) => (conversation?.admins ?? []).map(String).includes(String(userId));

/** "Asha is typing…" / "Asha and Ravi are typing…" / "3 people are typing…" */
export function typingText(typingMap, isGroup) {
  const names = Object.values(typingMap ?? {});
  if (names.length === 0) return '';
  if (!isGroup) return 'typing…';
  const first = names.map((n) => n.split(' ')[0]);
  if (first.length === 1) return `${first[0]} is typing…`;
  if (first.length === 2) return `${first[0]} and ${first[1]} are typing…`;
  return `${first.length} people are typing…`;
}
