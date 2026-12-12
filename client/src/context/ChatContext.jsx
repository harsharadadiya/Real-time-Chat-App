/**
 * ChatContext connects three things:
 *   1. the REST API (load chats and history, send messages and images)
 *   2. the Socket.io events (new messages, typing, read receipts, group changes)
 *   3. the reducer in chatReducer.js (one consistent state for the whole screen)
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { errorMessage } from '@/lib/api';
import { tempId } from '@/lib/utils';
import { conversationService, messageService } from '@/services';
import { useAuth } from './AuthContext';
import { chatReducer, initialChatState } from './chatReducer';
import { useSocket } from './SocketContext';

const ChatContext = createContext(null);
const TYPING_TIMEOUT_MS = 6000; // hide "typing…" if we hear nothing for 6 seconds

const pageIsVisible = () => typeof document === 'undefined' || document.visibilityState === 'visible';

/** Reads an image's width and height in the browser, so the bubble has the right shape while uploading */
function readImageSize(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ url, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ url, width: undefined, height: undefined });
    img.src = url;
  });
}

export function ChatProvider({ children }) {
  const { user } = useAuth();
  const { socket, notePresence } = useSocket();
  const navigate = useNavigate();
  const [state, dispatch] = useReducer(chatReducer, initialChatState);

  // Values that socket handlers need without re-subscribing
  const stateRef = useRef(state);
  stateRef.current = state;
  const activeIdRef = useRef(null);
  const typingTimers = useRef(new Map());
  const readTimer = useRef(null);
  const myId = user?._id;

  /* ---------------- Loading ---------------- */

  const loadConversations = useCallback(async () => {
    try {
      const conversations = await conversationService.list();
      notePresence(conversations.flatMap((c) => c.members));
      dispatch({ type: 'CONVERSATIONS_LOADED', conversations });
    } catch (error) {
      dispatch({ type: 'CONVERSATIONS_ERROR', error: errorMessage(error) });
    }
  }, [notePresence]);

  const loadMessages = useCallback(async (conversationId) => {
    dispatch({ type: 'MESSAGES_LOADING', conversationId });
    try {
      const page = await messageService.history(conversationId);
      dispatch({ type: 'MESSAGES_LOADED', conversationId, messages: page.messages, hasMore: page.hasMore });
    } catch (error) {
      dispatch({ type: 'MESSAGES_ERROR', conversationId, error: errorMessage(error) });
    }
  }, []);

  /** Message history pagination: load the 30 messages before the oldest one we have */
  const loadOlder = useCallback(async (conversationId) => {
    const thread = stateRef.current.messages[conversationId];
    if (!thread || thread.loadingOlder || !thread.hasMore) return;
    const oldest = thread.items.find((m) => !m.pending);
    if (!oldest) return;
    dispatch({ type: 'MESSAGES_LOADING', conversationId, older: true });
    try {
      const page = await messageService.history(conversationId, oldest._id);
      dispatch({ type: 'MESSAGES_LOADED', conversationId, messages: page.messages, hasMore: page.hasMore, older: true });
    } catch (error) {
      dispatch({ type: 'MESSAGES_ERROR', conversationId, error: errorMessage(error) });
      toast.error('Could not load older messages');
    }
  }, []);

  const refreshConversation = useCallback(async (conversationId) => {
    try {
      const conversation = await conversationService.get(conversationId);
      notePresence(conversation.members);
      dispatch({ type: 'CONVERSATION_UPSERT', conversation });
    } catch {
      /* removed or not allowed any more */
    }
  }, [notePresence]);

  /* ---------------- Read state ---------------- */

  const markRead = useCallback((conversationId) => {
    clearTimeout(readTimer.current);
    // A short delay groups several incoming messages into one request
    readTimer.current = setTimeout(() => {
      dispatch({ type: 'READ', conversationId, userId: myId, readAt: new Date().toISOString(), myId });
      conversationService.markRead(conversationId).catch(() => undefined);
    }, 250);
  }, [myId]);

  /** Called by the chat page when a conversation is opened */
  const openConversation = useCallback(
    (conversationId) => {
      activeIdRef.current = conversationId;
      if (!conversationId) return;
      const thread = stateRef.current.messages[conversationId];
      if (!thread?.loaded && !thread?.loading) loadMessages(conversationId);
      const conversation = stateRef.current.conversations.find((c) => c._id === conversationId);
      if (pageIsVisible() && (!conversation || conversation.unreadCount > 0)) markRead(conversationId);
    },
    [loadMessages, markRead]
  );

  /* ---------------- Sending ---------------- */

  const draftFor = (conversationId, extra) => {
    const clientId = tempId();
    return {
      _id: clientId,
      clientId,
      conversation: conversationId,
      sender: { _id: myId, name: user?.name, avatarColor: user?.avatarColor },
      createdAt: new Date().toISOString(),
      pending: true,
      status: 'sending',
      ...extra,
    };
  };

  const deliverText = useCallback(async (conversationId, clientId, text) => {
    try {
      const saved = await messageService.send(conversationId, text, clientId);
      dispatch({ type: 'MESSAGE_ADD', conversationId, message: saved, clientId, myId });
    } catch (error) {
      dispatch({ type: 'MESSAGE_PATCH', conversationId, clientId, patch: { status: 'failed', error: errorMessage(error) } });
    }
  }, [myId]);

  const deliverImage = useCallback(async (conversationId, clientId, file, caption) => {
    try {
      const saved = await messageService.sendImage(conversationId, file, caption, clientId, (progress) =>
        dispatch({ type: 'MESSAGE_PATCH', conversationId, clientId, patch: { progress } })
      );
      dispatch({ type: 'MESSAGE_ADD', conversationId, message: saved, clientId, myId });
    } catch (error) {
      dispatch({ type: 'MESSAGE_PATCH', conversationId, clientId, patch: { status: 'failed', error: errorMessage(error) } });
    }
  }, [myId]);

  /** Shows the message at once ("sending…"), then saves it; Socket.io tells everyone else */
  const sendText = useCallback(
    (conversationId, text) => {
      const draft = draftFor(conversationId, { type: 'text', text });
      dispatch({ type: 'MESSAGE_PENDING', conversationId, message: draft });
      deliverText(conversationId, draft.clientId, text);
    },
    [deliverText] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const sendImage = useCallback(
    async (conversationId, file, caption = '') => {
      const { url, width, height } = await readImageSize(file);
      const draft = draftFor(conversationId, { type: 'image', text: caption, image: { url, width, height }, localPreview: url, progress: 0, file });
      dispatch({ type: 'MESSAGE_PENDING', conversationId, message: draft });
      deliverImage(conversationId, draft.clientId, file, caption);
    },
    [deliverImage] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const retryMessage = useCallback(
    (conversationId, message) => {
      dispatch({ type: 'MESSAGE_PATCH', conversationId, clientId: message.clientId, patch: { status: 'sending', error: null, progress: 0 } });
      if (message.type === 'image') deliverImage(conversationId, message.clientId, message.file, message.text);
      else deliverText(conversationId, message.clientId, message.text);
    },
    [deliverImage, deliverText]
  );

  const discardMessage = useCallback((conversationId, clientId) => dispatch({ type: 'MESSAGE_DISCARD', conversationId, clientId }), []);

  /* ---------------- Typing ---------------- */

  const emitTyping = useCallback((conversationId, isTyping) => socket?.emit(isTyping ? 'typing:start' : 'typing:stop', { conversationId }), [socket]);

  /* ---------------- Conversations & groups ---------------- */

  const upsert = (conversation) => {
    notePresence(conversation.members);
    dispatch({ type: 'CONVERSATION_UPSERT', conversation });
    return conversation;
  };

  const actions = useMemo(
    () => ({
      startDirectChat: async (userId) => upsert(await conversationService.startDirect(userId)),
      createGroup: async (name, memberIds) => upsert(await conversationService.createGroup(name, memberIds)),
      renameGroup: async (id, name) => upsert(await conversationService.rename(id, name)),
      addMembers: async (id, memberIds) => upsert(await conversationService.addMembers(id, memberIds)),
      removeMember: async (id, userId) => {
        await conversationService.removeMember(id, userId);
        if (userId === myId) dispatch({ type: 'CONVERSATION_REMOVE', conversationId: id });
        else await refreshConversation(id);
      },
    }),
    [myId, refreshConversation] // eslint-disable-line react-hooks/exhaustive-deps
  );

  /* ---------------- Socket.io events ---------------- */

  useEffect(() => {
    if (!user) {
      dispatch({ type: 'RESET' });
      return;
    }
    loadConversations();
  }, [user?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!socket) return undefined;
    let firstConnect = true;

    const onConnect = () => {
      // After a reconnect we may have missed events: reload the list and the open chat
      if (firstConnect) {
        firstConnect = false;
        return;
      }
      loadConversations();
      if (activeIdRef.current) loadMessages(activeIdRef.current);
    };

    const onMessage = ({ message, conversationId, clientId }) => {
      const known = stateRef.current.conversations.some((c) => c._id === conversationId);
      const isActive = activeIdRef.current === conversationId && pageIsVisible();
      const fromMe = message.sender?._id === myId;
      dispatch({ type: 'MESSAGE_ADD', conversationId, message, clientId, myId, countAsUnread: !isActive && message.type !== 'system' });
      if (!known) refreshConversation(conversationId);
      if (isActive && !fromMe) markRead(conversationId);
    };

    const onConversationNew = ({ conversation }) => {
      notePresence(conversation.members);
      dispatch({ type: 'CONVERSATION_UPSERT', conversation });
    };
    const onConversationUpdated = (payload) => {
      if (!payload.conversation) return refreshConversation(payload.conversationId);
      notePresence(payload.conversation.members);
      dispatch({ type: 'CONVERSATION_UPSERT', conversation: payload.conversation });
    };

    const onConversationRemoved = ({ conversationId }) => {
      const conversation = stateRef.current.conversations.find((c) => c._id === conversationId);
      dispatch({ type: 'CONVERSATION_REMOVE', conversationId });
      if (activeIdRef.current === conversationId) {
        toast.info(`You are no longer a member of ${conversation?.name ?? 'this group'}`);
        navigate('/');
      }
    };

    const onRead = ({ conversationId, userId, readAt }) => dispatch({ type: 'READ', conversationId, userId, readAt, myId });

    const onTyping = ({ conversationId, userId, name, isTyping }) => {
      if (userId === myId) return; // my own typing from another tab
      const key = `${conversationId}:${userId}`;
      clearTimeout(typingTimers.current.get(key));
      dispatch({ type: 'TYPING', conversationId, userId, name, isTyping });
      if (isTyping) {
        typingTimers.current.set(key, setTimeout(() => dispatch({ type: 'TYPING', conversationId, userId, isTyping: false }), TYPING_TIMEOUT_MS));
      }
    };

    socket.on('connect', onConnect);
    socket.on('message:new', onMessage);
    socket.on('conversation:new', onConversationNew);
    socket.on('conversation:updated', onConversationUpdated);
    socket.on('conversation:removed', onConversationRemoved);
    socket.on('conversation:read', onRead);
    socket.on('typing', onTyping);
    return () => {
      socket.off('connect', onConnect);
      socket.off('message:new', onMessage);
      socket.off('conversation:new', onConversationNew);
      socket.off('conversation:updated', onConversationUpdated);
      socket.off('conversation:removed', onConversationRemoved);
      socket.off('conversation:read', onRead);
      socket.off('typing', onTyping);
    };
  }, [socket, myId, loadConversations, loadMessages, refreshConversation, markRead, navigate, notePresence]);

  // Coming back to the tab: mark the open chat as read
  useEffect(() => {
    const onVisible = () => {
      const id = activeIdRef.current;
      const conversation = stateRef.current.conversations.find((c) => c._id === id);
      if (pageIsVisible() && id && conversation?.unreadCount > 0) markRead(id);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [markRead]);

  // Unread total in the browser tab title: "(3) Relay"
  const totalUnread = state.conversations.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0);
  useEffect(() => {
    document.title = totalUnread > 0 ? `(${totalUnread}) Relay` : 'Relay';
  }, [totalUnread]);

  const value = useMemo(
    () => ({
      ...state,
      totalUnread,
      loadConversations,
      loadMessages,
      loadOlder,
      openConversation,
      sendText,
      sendImage,
      retryMessage,
      discardMessage,
      emitTyping,
      ...actions,
    }),
    [state, totalUnread, loadConversations, loadMessages, loadOlder, openConversation, sendText, sendImage, retryMessage, discardMessage, emitTyping, actions]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useChat() {
  const context = useContext(ChatContext);
  if (!context) throw new Error('useChat must be used inside <ChatProvider>');
  return context;
}
