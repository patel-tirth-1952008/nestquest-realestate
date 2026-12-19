import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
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

  // Restore the session on first load. Only a 401 means "logged out": a slow or sleeping server
  // (Render's free plan takes ~50 s to wake) is retried instead of throwing the user to /login.
  useEffect(() => {
    if (!tokenStore.get()) return;
    let cancelled = false;
    (async () => {
      for (let attempt = 0; attempt < 3 && !cancelled; attempt += 1) {
        try {
          const res = await api.get<{ user: User }>('/users/me', { timeout: 60_000 });
          if (!cancelled) setUser(res.data.user);
          break;
        } catch (err) {
          if (axios.isAxiosError(err) && err.response?.status === 401) break;
          await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
        }
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Drop private cached data (my listings, visits, saved homes) so the next user never sees it. */
  const dropPrivateData = useCallback(() => {
    qc.removeQueries({ queryKey: ['appointments'] });
    qc.removeQueries({ queryKey: ['properties', 'mine'] });
    qc.removeQueries({ queryKey: ['saved'] });
    try {
      sessionStorage.removeItem('nq_firecrawl_key');
    } catch {
      /* storage unavailable */
    }
  }, [qc]);

  const clear = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    dropPrivateData();
  }, [dropPrivateData]);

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

  const setSession = useCallback(
    (token: string, u: User) => {
      if (user && user.id !== u.id) dropPrivateData(); // e.g. password reset for another account
      tokenStore.set(token);
      setUser(u);
    },
    [user, dropPrivateData],
  );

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
