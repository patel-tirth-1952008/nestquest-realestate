/** AI Property Hub pipeline: search -> dedupe -> drop rentals -> scrape -> rank. */
import * as firecrawl from './firecrawl.js';
import { dedupe, isRental, parseInrPrice, hostOf } from './listingUtils.js';
import { rankListings } from './ranker.js';

const SCRAPE_LIMIT = 6;
/** Hard cap for one search, safely under Cloudflare's 100 s proxy timeout in front of Render. */
const DEADLINE_MS = 75_000;

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx], idx);
      }
    }),
  );
  return out;
}

export async function runHub(brief, { firecrawlKey, anthropicKey }) {
  const parts = [brief.query, brief.propertyType && brief.propertyType !== 'any' ? brief.propertyType : '', brief.city ? `in ${brief.city}` : '', 'for sale'];
  const searchQuery = parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

  const signal = AbortSignal.timeout(DEADLINE_MS);
  const hits = await firecrawl.search(firecrawlKey, searchQuery, 10, signal);
  const unique = dedupe(hits);
  const forSale = unique.filter((h) => !isRental(h));
  const toScrape = forSale.slice(0, SCRAPE_LIMIT);

  const scraped = await mapLimit(toScrape, 3, (h) => (signal.aborted ? null : firecrawl.scrape(firecrawlKey, h.url, signal)));
  const candidates = toScrape
    .map((h, i) => {
      const page = scraped[i];
      const markdown = page?.markdown || '';
      return {
        id: `L${i + 1}`,
        url: h.url,
        title: h.title || page?.title || hostOf(h.url),
        description: h.description,
        markdown,
        scraped: Boolean(page),
        priceInr: parseInrPrice(`${h.title} ${h.description} ${markdown.slice(0, 4000)}`),
      };
    })
    // A page can only be judged a rental once we've read it.
    .filter((c) => !/\b(for rent|monthly rent|to[- ]let)\b/i.test(c.markdown.slice(0, 1500)));

  const { method, model, rankings } = await rankListings(brief, candidates, { anthropicKey, signal });
  const byId = new Map(rankings.map((r) => [r.id, r]));
  const results = candidates
    .map((c) => {
      const r = byId.get(c.id) || {};
      return {
        url: c.url,
        title: c.title,
        source: hostOf(c.url),
        snippet: (c.description || c.markdown.replace(/[#*_>`[\]()!|-]+/g, ' ').replace(/\s+/g, ' ').slice(0, 240)).trim(),
        score: r.score ?? 0,
        reason: r.reason || '',
        priceInr: r.priceInr ?? c.priceInr ?? null,
        bedrooms: r.bedrooms ?? null,
        areaSqft: r.areaSqft ?? null,
        locality: r.locality ?? null,
        scraped: c.scraped,
      };
    })
    .filter((r) => !(brief.budgetMax && r.priceInr && r.priceInr > brief.budgetMax * 1.5))
    .sort((a, b) => b.score - a.score);

  return {
    query: searchQuery,
    ranking: { method, ...(model ? { model } : {}) },
    stats: { found: hits.length, duplicatesRemoved: hits.length - unique.length, rentalsRemoved: unique.length - forSale.length, scraped: scraped.filter(Boolean).length, returned: results.length },
    results,
  };
}
