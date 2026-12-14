/**
 * Small in-process response cache for hot, public, read-only endpoints (property search and
 * property details). Entries are short-lived and the whole cache is cleared on any property write,
 * so readers never see stale data for more than an instant after a change.
 * (One API instance on Render's free plan, so an in-memory cache is coherent. With several
 * instances you would swap this for Redis.)
 */
import { LRUCache } from 'lru-cache';

const store = new LRUCache({ max: 500, ttl: 60_000 });
let generation = 0;

export const cache = {
  get: (key) => store.get(key),
  set: (key, value) => store.set(key, value),
  /** Drop everything (called after any property create/update/delete). */
  bust() {
    generation += 1;
    store.clear();
  },
  get generation() {
    return generation;
  },
  stats: () => ({ size: store.size, generation }),
};
