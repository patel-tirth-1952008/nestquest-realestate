/**
 * Location search tuned for Indian users:
 *  - old and new city names are interchangeable (Bangalore = Bengaluru, Gurgaon = Gurugram, ...)
 *  - "Whitefield, Bengaluru", "koramangala bengaluru" or "flat in andheri 400099" work: every word
 *    must match some part of the address (city, locality, state, PIN or street).
 */
import { escapeRegex } from '../validation.js';

const CITY_ALIASES = {
  bangalore: 'bengaluru', bengaluru: 'bengaluru', bombay: 'mumbai', gurgaon: 'gurugram', madras: 'chennai', calcutta: 'kolkata',
  poona: 'pune', cochin: 'kochi', mysore: 'mysuru', trivandrum: 'thiruvananthapuram', vizag: 'visakhapatnam', baroda: 'vadodara',
  mangalore: 'mangaluru', belgaum: 'belagavi', hubli: 'hubballi', calicut: 'kozhikode', allahabad: 'prayagraj', pondicherry: 'puducherry',
  benares: 'varanasi', banaras: 'varanasi', 'new delhi': 'delhi', 'navi mumbai': 'navi mumbai',
};
// Filler and property-type words belong to other filters, not to the address.
const STOPWORDS = new Set(['in', 'near', 'at', 'the', 'of', 'and', 'for', 'sale', 'city', 'flat', 'flats', 'apartment', 'apartments', 'house', 'houses', 'villa', 'villas', 'plot', 'plots', 'home', 'homes', 'property', 'properties', 'bhk', 'rk']);

/** Normalised, alias-resolved city key used for exact city filtering ("Bangalore" -> "bengaluru"). */
export function cityKey(city = '') {
  const c = String(city).trim().toLowerCase().replace(/\s+/g, ' ');
  return CITY_ALIASES[c] ?? c;
}

/** Turns free text into words, resolving city aliases (multi-word ones first). */
export function locationTokens(text = '') {
  let s = ` ${String(text).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ')} `;
  for (const [alias, canonical] of Object.entries(CITY_ALIASES)) {
    if (alias.includes(' ')) s = s.replaceAll(` ${alias} `, ` ${canonical.replace(/ /g, '_')} `);
  }
  return [...new Set(
    s.trim().split(' ')
      .filter((w) => w.length > 1 && !STOPWORDS.has(w) && !(/^\d+$/.test(w) && w.length < 3))
      .map((w) => (CITY_ALIASES[w] ?? w).replace(/_/g, ' ')),
  )].slice(0, 6);
}

/** Mongo filter: every word must appear in one of the address fields. null when nothing to match. */
export function locationFilter(text) {
  const words = locationTokens(text);
  if (!words.length) return null;
  return {
    $and: words.map((w) => {
      const rx = new RegExp(escapeRegex(w), 'i');
      return { $or: [{ 'location.cityKey': rx }, { 'location.city': rx }, { 'location.locality': rx }, { 'location.state': rx }, { 'location.pincode': rx }, { 'location.address': rx }] };
    }),
  };
}
