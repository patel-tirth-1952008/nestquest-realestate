/** Pure helpers for the AI hub: URL canonicalisation, rental detection, INR price parsing. */

export function canonicalUrl(raw) {
  try {
    const u = new URL(raw);
    if (!['http:', 'https:'].includes(u.protocol)) return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    const path = u.pathname.replace(/\/+$/, '') || '/';
    return `https://${host}${path.toLowerCase()}`;
  } catch {
    return null;
  }
}

/** De-duplicate by canonical URL (keeps the first, i.e. the best-ranked search hit). */
export function dedupe(results) {
  const seen = new Set();
  const out = [];
  for (const r of results) {
    const key = canonicalUrl(r.url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...r, canonical: key });
  }
  return out;
}

const RENTAL_URL = /(^|[/_-])(rent|rental|rentals|for-rent|to-let|tolet|lease|pg|paying-guest|flatmates?|co-living)([/_.-]|$)/i;
const RENTAL_TEXT = /\b(for rent|on rent|to[- ]let|for lease|on lease|paying guest|\bpg\b|flatmates?|rent(?:al)? (?:of|at|for) ₹|per month|\/\s?month|monthly rent|rent\s*:)/i;

/** True when a search hit is a rental rather than a property for sale. */
export function isRental({ url = '', title = '', description = '' }) {
  let path = '';
  try {
    path = new URL(url).pathname;
  } catch {
    /* ignore */
  }
  return RENTAL_URL.test(path) || RENTAL_TEXT.test(`${title} ${description}`);
}

/**
 * Finds the first INR amount in text: "₹1.25 Cr", "Rs. 85 Lakh", "INR 9,500,000", "₹ 75,00,000".
 * Returns whole rupees or null.
 */
export function parseInrPrice(text = '') {
  const m = /(?:₹|rs\.?|inr)\s*([\d.,]+)\s*(crore|cr|lakh|lac|l|k)?\b/i.exec(text);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  if (!Number.isFinite(n) || n <= 0) return null;
  const unit = (m[2] || '').toLowerCase();
  const mult = unit.startsWith('cr') ? 1e7 : ['lakh', 'lac', 'l'].includes(unit) ? 1e5 : unit === 'k' ? 1e3 : 1;
  const value = Math.round(n * mult);
  return value >= 100_000 ? value : null; // anything under ₹1 lakh is not a sale price
}

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}
