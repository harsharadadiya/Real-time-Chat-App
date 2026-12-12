// Who is logged in? Shared with the whole app through React Context.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { setUnauthorizedHandler, tokenStore } from '@/lib/api';
import { authService } from '@/services';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // While we check a saved token on first load, protected pages wait instead of redirecting
  const [initializing, setInitializing] = useState(() => Boolean(tokenStore.get()));

  const startSession = useCallback(({ token, user: nextUser }) => {
    tokenStore.set(token);
    setUser(nextUser);
    return nextUser;
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  // Any 401 from the API with our token = the session ended
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (tokenStore.get()) toast.error('Your session has ended. Please log in again.');
      logout();
    });
  }, [logout]);

  // On page load: if a token is saved, ask the server who we are
  useEffect(() => {
    if (!tokenStore.get()) return;
    authService
      .me()
      .then(setUser)
      .catch(() => tokenStore.clear())
      .finally(() => setInitializing(false));
  }, []);

  const value = useMemo(
    () => ({
      user,
      initializing,
      setUser,
      logout,
      login: async (data) => startSession(await authService.login(data)),
      register: async (data) => startSession(await authService.register(data)),
    }),
    [user, initializing, logout, startSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
