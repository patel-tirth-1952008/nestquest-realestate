/**
 * fetch() with retries and exponential backoff + full jitter.
 * Retries on network errors, 408, 429 and 5xx. Honours Retry-After (seconds or HTTP date).
 */
const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function backoffDelay(attempt, { baseMs = 500, maxMs = 8000, random = Math.random } = {}) {
  const cap = Math.min(maxMs, baseMs * 2 ** attempt);
  return Math.round(cap / 2 + random() * (cap / 2));
}

function retryAfterMs(res) {
  const h = res.headers.get('retry-after');
  if (!h) return null;
  const secs = Number(h);
  if (!Number.isNaN(secs)) return Math.max(0, secs * 1000);
  const when = Date.parse(h);
  return Number.isNaN(when) ? null : Math.max(0, when - Date.now());
}

export async function fetchWithRetry(url, init = {}, opts = {}) {
  const { retries = 3, baseMs = 500, maxMs = 8000, timeoutMs = 30_000, fetchImpl = globalThis.fetch, onRetry } = opts;
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      if (!RETRYABLE.has(res.status) || attempt === retries) return res;
      const wait = Math.min(maxMs, retryAfterMs(res) ?? backoffDelay(attempt, { baseMs, maxMs }));
      onRetry?.({ attempt: attempt + 1, status: res.status, wait });
      await sleep(wait);
    } catch (err) {
      lastErr = err;
      if (attempt === retries) throw err;
      const wait = backoffDelay(attempt, { baseMs, maxMs });
      onRetry?.({ attempt: attempt + 1, error: err.message, wait });
      await sleep(wait);
    }
  }
  throw lastErr;
}
