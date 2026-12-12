/**
 * All chat data lives in one reducer (React useReducer):
 *   conversations – my chats, newest activity first
 *   messages      – per conversation: { items, hasMore, loading, loadingOlder, loaded, error }
 *   typing        – per conversation: { userId: name } of people typing right now
 *
 * Every change is an "action". Socket events and API answers both dispatch actions,
 * so the screen always shows one consistent state.
 */

export const initialChatState = { conversations: [], loaded: false, error: null, messages: {}, typing: {} };

const emptyThread = { items: [], hasMore: true, loading: false, loadingOlder: false, loaded: false, error: null };
const byActivity = (a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt);
const idOf = (x) => (x && typeof x === 'object' ? x._id : x);

function updateThread(state, conversationId, change) {
  const thread = state.messages[conversationId] ?? emptyThread;
  return { ...state, messages: { ...state.messages, [conversationId]: { ...thread, ...change(thread) } } };
}

function updateConversation(state, conversationId, change) {
  return { ...state, conversations: state.conversations.map((c) => (c._id === conversationId ? { ...c, ...change(c) } : c)).sort(byActivity) };
}

export function chatReducer(state, action) {
  switch (action.type) {
    case 'CONVERSATIONS_LOADED':
      return { ...state, conversations: [...action.conversations].sort(byActivity), loaded: true, error: null };

    case 'CONVERSATIONS_ERROR':
      return { ...state, loaded: true, error: action.error };

    case 'CONVERSATION_UPSERT': {
      const incoming = action.conversation;
      const existing = state.conversations.find((c) => c._id === incoming._id);
      const merged = existing
        ? { ...existing, ...incoming, unreadCount: incoming.unreadCount ?? existing.unreadCount }
        : { ...incoming, unreadCount: incoming.unreadCount ?? 0 };
      return { ...state, conversations: [merged, ...state.conversations.filter((c) => c._id !== incoming._id)].sort(byActivity) };
    }

    case 'CONVERSATION_REMOVE': {
      const { [action.conversationId]: _removed, ...messages } = state.messages;
      return { ...state, conversations: state.conversations.filter((c) => c._id !== action.conversationId), messages };
    }

    case 'MESSAGES_LOADING':
      return updateThread(state, action.conversationId, () => (action.older ? { loadingOlder: true } : { loading: true, error: null }));

    case 'MESSAGES_LOADED':
      return updateThread(state, action.conversationId, (thread) => {
        if (action.older) {
          const known = new Set(thread.items.map((m) => m._id));
          return { items: [...action.messages.filter((m) => !known.has(m._id)), ...thread.items], hasMore: action.hasMore, loadingOlder: false };
        }
        // Fresh newest page: keep my drafts that are still sending, and older pages already loaded
        const fresh = new Set(action.messages.map((m) => m._id));
        const oldestFresh = action.messages[0]?._id;
        const olderKept = thread.items.filter((m) => !m.pending && !fresh.has(m._id) && oldestFresh && m._id < oldestFresh);
        const drafts = thread.items.filter((m) => m.pending);
        return {
          items: [...olderKept, ...action.messages, ...drafts],
          hasMore: olderKept.length ? thread.hasMore : action.hasMore,
          loading: false,
          loaded: true,
          error: null,
        };
      });

    case 'MESSAGES_ERROR':
      return updateThread(state, action.conversationId, () => ({ loading: false, loadingOlder: false, error: action.error }));

    case 'MESSAGE_PENDING': {
      const next = updateThread(state, action.conversationId, (thread) => ({ items: [...thread.items, action.message] }));
      return updateConversation(next, action.conversationId, () => ({ lastMessage: action.message, lastMessageAt: action.message.createdAt }));
    }

    case 'MESSAGE_PATCH':
      return updateThread(state, action.conversationId, (thread) => ({
        items: thread.items.map((m) => (m.clientId === action.clientId ? { ...m, ...action.patch } : m)),
      }));

    case 'MESSAGE_DISCARD':
      return updateThread(state, action.conversationId, (thread) => ({ items: thread.items.filter((m) => m.clientId !== action.clientId) }));

    case 'MESSAGE_ADD': {
      const { message, conversationId, clientId, myId, countAsUnread } = action;
      let isNew = true;
      let next = updateThread(state, conversationId, (thread) => {
        if (thread.items.some((m) => m._id === message._id)) {
          isNew = false;
          return {};
        }
        const draftIndex = clientId ? thread.items.findIndex((m) => m.clientId === clientId) : -1;
        if (draftIndex >= 0) {
          const items = [...thread.items];
          items[draftIndex] = { ...message, clientId, localPreview: items[draftIndex].localPreview };
          return { items };
        }
        return { items: [...thread.items, message] };
      });
      if (!isNew) return state;
      const fromMe = idOf(message.sender) === myId;
      next = updateConversation(next, conversationId, (c) => ({
        lastMessage: message,
        lastMessageAt: message.createdAt,
        unreadCount: fromMe ? 0 : countAsUnread ? (c.unreadCount ?? 0) + 1 : c.unreadCount,
      }));
      // Whoever sent a message has stopped typing
      const typing = { ...(next.typing[conversationId] ?? {}) };
      delete typing[idOf(message.sender)];
      return { ...next, typing: { ...next.typing, [conversationId]: typing } };
    }

    case 'READ':
      return updateConversation(state, action.conversationId, (c) => ({
        lastRead: { ...(c.lastRead ?? {}), [action.userId]: action.readAt },
        ...(action.userId === action.myId && { unreadCount: 0 }),
      }));

    case 'TYPING': {
      const current = { ...(state.typing[action.conversationId] ?? {}) };
      if (action.isTyping) current[action.userId] = action.name;
      else delete current[action.userId];
      return { ...state, typing: { ...state.typing, [action.conversationId]: current } };
    }

    case 'RESET':
      return initialChatState;

    default:
      return state;
  }
}
