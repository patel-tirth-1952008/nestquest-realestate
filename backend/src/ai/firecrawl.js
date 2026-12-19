/**
 * Minimal Firecrawl v2 client. The caller's own API key is passed per call (bring-your-own-key):
 * it is never stored, cached or logged by this server.
 */
import config from '../config.js';
import { HttpError } from '../lib/httpError.js';
import { fetchWithRetry } from '../lib/retry.js';

let fetchImpl = (...a) => globalThis.fetch(...a);
/** Test hook: swap the network layer. */
export const setFirecrawlFetch = (fn) => {
  fetchImpl = fn || ((...a) => globalThis.fetch(...a));
};

async function call(path, key, body, { retries = 3, timeoutMs = 45_000, signal } = {}) {
  const res = await fetchWithRetry(
    `${config.ai.firecrawlBaseUrl}${path}`,
    { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(body) },
    { retries, baseMs: process.env.NODE_ENV === 'test' ? 5 : 600, maxMs: 8000, timeoutMs, fetchImpl, signal },
  );
  if (res.status === 401 || res.status === 403) throw new HttpError(400, 'Firecrawl rejected your API key. Check it and try again.');
  if (res.status === 402) throw new HttpError(402, 'Your Firecrawl account is out of credits.');
  if (res.status === 429) throw new HttpError(429, 'Firecrawl is rate-limiting your key. Wait a minute and try again.');
  if (!res.ok) throw new HttpError(502, `Firecrawl is unavailable right now (HTTP ${res.status}). Please try again shortly.`);
  return res.json();
}

/** Web search, India-focused. Returns [{ url, title, description }]. */
export async function search(key, query, limit = 10, signal) {
  const json = await call('/v2/search', key, { query, limit, country: 'IN', location: 'India' }, { retries: 2, timeoutMs: 25_000, signal });
  const web = json?.data?.web ?? (Array.isArray(json?.data) ? json.data : []);
  return web.filter((r) => r && typeof r.url === 'string').map((r) => ({ url: r.url, title: String(r.title || ''), description: String(r.description || '') }));
}

/** Scrape one page to markdown. Returns null on failure (one bad page must not sink the search). */
export async function scrape(key, url, signal) {
  try {
    const json = await call('/v2/scrape', key, { url, formats: ['markdown'], onlyMainContent: true, timeout: 20000 }, { retries: 1, timeoutMs: 25_000, signal });
    return { markdown: String(json?.data?.markdown || ''), title: String(json?.data?.metadata?.title || '') };
  } catch (err) {
    if (err.status === 400 || err.status === 402) throw err; // key problems affect every page: surface them
    return null;
  }
}
