import axios, { AxiosError } from 'axios';

export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
export const SITE_URL = (import.meta.env.VITE_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
export const AI_HUB_ENABLED = String(import.meta.env.VITE_ENABLE_AI_HUB).toLowerCase() === 'true';

const TOKEN_KEY = 'nq_token';
export const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** Fired when the API says our session is no longer valid; AuthContext listens and logs out. */
export const SESSION_EXPIRED_EVENT = 'nq:session-expired';

export const api = axios.create({ baseURL: `${API_URL}/api`, timeout: 30_000 });

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError<{ code?: string }>) => {
    // Only a bad *session* logs the user out, never some other 401-shaped answer.
    if (error.response?.status === 401 && error.response.data?.code === 'SESSION_EXPIRED') {
      tokenStore.clear();
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  },
);

/** A human-readable message for any API / network error. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string } | undefined;
    if (data?.error) return data.error;
    if (err.code === 'ECONNABORTED') return 'The server took too long to respond. Please try again.';
    if (!err.response) return 'Cannot reach the server. Check your connection and try again.';
    if (err.response.status === 429) return 'Too many requests. Please wait a moment and try again.';
  }
  return fallback;
}

/** Field-level validation errors from a 400 response, keyed by field name. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (axios.isAxiosError(err)) {
    const details = (err.response?.data as { details?: { fields?: Record<string, string> } } | undefined)?.details;
    return details?.fields ?? {};
  }
  return {};
}

/** A fresh key per form submission makes retries and double-clicks safe on the server. */
export const newIdempotencyKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/**
 * Absolute, size-optimised image URL.
 *  - ImageKit URLs get an on-the-fly resize transformation (?tr=w-...).
 *  - Unsplash URLs get a width parameter.
 *  - Local-dev uploads ("/uploads/...") are served by the API.
 */
export function imageUrl(url: string | null | undefined, width = 800): string {
  if (!url) return '';
  if (url.startsWith('/')) return `${API_URL}${url}`;
  try {
    const u = new URL(url);
    if (u.hostname.endsWith('imagekit.io')) u.searchParams.set('tr', `w-${width},q-80,f-auto`);
    else if (u.hostname === 'images.unsplash.com') u.searchParams.set('w', String(width));
    return u.toString();
  } catch {
    return url;
  }
}
