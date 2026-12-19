/**
 * Small in-process response cache for hot, public, read-only endpoints (property search, details,
 * meta, sitemap). Bounded by total size (not just entry count), entries live 60 s, and the whole
 * cache is cleared on any property write.
 *
 * Race-safe: a read that started *before* a write must not store its (now stale) result *after*
 * the write cleared the cache. Callers take `cache.generation` before querying and pass it to
 * `set`; a result from an older generation is dropped.
 * (One API instance on Render's free plan, so an in-memory cache is coherent. With several
 * instances you would swap this for Redis.)
 */
import { LRUCache } from 'lru-cache';

const store = new LRUCache({
  maxSize: 32 * 1024 * 1024, // ~32 MB of JSON
  sizeCalculation: (value) => Math.max(1, (typeof value === 'string' ? value : JSON.stringify(value)).length),
  ttl: 60_000,
});
let generation = 0;

export const cache = {
  get: (key) => store.get(key),
  get generation() {
    return generation;
  },
  /** Stores only if no write happened since `gen` was read. */
  set(key, value, gen = generation) {
    if (gen === generation) store.set(key, value);
  },
  bust() {
    generation += 1;
    store.clear();
  },
};
