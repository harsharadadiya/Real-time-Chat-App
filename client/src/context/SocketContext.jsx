/**
 * The Socket.io connection (modules 3 and 4).
 *  • Connects with the login token as soon as someone is logged in; disconnects on logout.
 *  • Reconnects by itself if the network drops (status: "reconnecting").
 *  • Keeps track of who is online and when they were last seen (presence).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { toast } from 'sonner';
import { SERVER_URL, tokenStore } from '@/lib/api';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user, logout } = useAuth();
  const [socket, setSocket] = useState(null);
  const [status, setStatus] = useState('disconnected'); // connecting | connected | reconnecting | disconnected
  const [online, setOnline] = useState(() => new Set());
  const [lastSeen, setLastSeen] = useState({});

  useEffect(() => {
    if (!user) return undefined;

    // auth as a function = the newest token is sent on every (re)connect
    const s = io(SERVER_URL || undefined, {
      auth: (callback) => callback({ token: tokenStore.get() }),
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });
    setSocket(s);
    setStatus('connecting');

    s.on('connect', () => setStatus('connected'));
    s.on('disconnect', (reason) => setStatus(reason === 'io client disconnect' ? 'disconnected' : 'reconnecting'));
    s.on('connect_error', (error) => {
      if (error.message?.startsWith('UNAUTHORIZED')) {
        toast.error('Your session has ended. Please log in again.');
        logout();
      } else {
        setStatus('reconnecting');
      }
    });

    // Presence
    s.on('presence:init', ({ online: ids }) => setOnline(new Set(ids)));
    s.on('presence:update', ({ userId, online: isOn, lastSeen: seen }) => {
      setOnline((prev) => {
        const next = new Set(prev);
        if (isOn) next.add(userId);
        else next.delete(userId);
        return next;
      });
      if (seen) setLastSeen((prev) => ({ ...prev, [userId]: seen }));
    });

    return () => {
      s.disconnect();
      setSocket(null);
      setStatus('disconnected');
      setOnline(new Set());
    };
  }, [user?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Fresh data from the REST API (chat list, a new chat, search) says who is online right now.
   * We only hear live presence events for people we already share a chat with, so a brand-new
   * chat partner's status comes from here.
   */
  const notePresence = useCallback((users = []) => {
    const known = users.filter((u) => u && typeof u === 'object' && typeof u.online === 'boolean');
    if (!known.length) return;
    setOnline((prev) => {
      const next = new Set(prev);
      known.forEach((u) => (u.online ? next.add(String(u._id)) : next.delete(String(u._id))));
      return next;
    });
  }, []);

  const isOnline = useCallback((userId) => Boolean(userId) && (userId === user?._id || online.has(String(userId))), [online, user?._id]);

  const value = useMemo(() => ({ socket, status, isOnline, lastSeen, notePresence }), [socket, status, isOnline, lastSeen, notePresence]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) throw new Error('useSocket must be used inside <SocketProvider>');
  return context;
}
