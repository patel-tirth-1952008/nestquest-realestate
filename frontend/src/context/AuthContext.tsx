import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, tokenStore, SESSION_EXPIRED_EVENT } from '../lib/api';
import type { User } from '../lib/types';

interface AuthState {
  user: User | null;
  /** true until we know whether the stored token is still valid */
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: { name: string; email: string; password: string; phone?: string }) => Promise<User>;
  /** Store a session returned by another endpoint (e.g. reset password). */
  setSession: (token: string, user: User) => void;
  updateUser: (user: User) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(() => Boolean(tokenStore.get()));

  // Restore the session on first load.
  useEffect(() => {
    if (!tokenStore.get()) return;
    let cancelled = false;
    api
      .get<{ user: User }>('/users/me')
      .then((res) => !cancelled && setUser(res.data.user))
      .catch(() => !cancelled && setUser(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const clear = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    // Drop private cached data (my listings, my appointments) so the next user never sees it.
    qc.removeQueries({ queryKey: ['appointments'] });
    qc.removeQueries({ queryKey: ['properties', 'mine'] });
  }, [qc]);

  useEffect(() => {
    const onExpired = () => {
      if (user) toast.error('Your session has expired. Please log in again.');
      clear();
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [clear, user]);

  // Log out everywhere at once when the token is cleared in another tab.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'nq_token' && !e.newValue) clear();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [clear]);

  const setSession = useCallback((token: string, u: User) => {
    tokenStore.set(token);
    setUser(u);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      setSession,
      updateUser: setUser,
      async login(email, password) {
        const { data } = await api.post<{ token: string; user: User }>('/auth/login', { email, password });
        setSession(data.token, data.user);
        return data.user;
      },
      async register(body) {
        const { data } = await api.post<{ token: string; user: User }>('/auth/register', body);
        setSession(data.token, data.user);
        return data.user;
      },
      logout() {
        clear();
        toast.success('You have been logged out.');
      },
    }),
    [user, loading, setSession, clear],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
