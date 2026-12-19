/** Shared Zod building blocks used by several routes. */
import { z } from 'zod';

export { z };

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id.');
export const emailSchema = z.email('Enter a valid email address.').trim().toLowerCase().max(254);
export const nameSchema = z.string().trim().min(2, 'Name must be at least 2 characters.').max(80);
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password must be at most 72 characters.')
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Password must contain at least one letter and one number.');
/**
 * Indian mobile number, or empty. Deliberately has NO .default(): in Zod 4 a default still applies
 * inside .optional(), which would silently wipe the stored phone on a partial PATCH.
 */
export const phoneSchema = z
  .string()
  .trim()
  .max(20)
  .refine((p) => p === '' || /^(\+91[\s-]?)?[6-9]\d{9}$/.test(p.replace(/[\s-]/g, '')), 'Enter a valid 10-digit Indian mobile number.');

export const blankToUndef = (v) => (v === '' || v === null ? undefined : v);
/** Optional field where an empty string counts as "not provided" (HTML forms send ""). */
export const opt = (schema) => z.preprocess(blankToUndef, schema.optional());
/** "a,b" | ["a","b"] | "a" -> ["a","b"] / ["a"]; undefined/"" -> undefined. */
export const toArray = (v) => (v === undefined || v === '' ? undefined : Array.isArray(v) ? v : String(v).split(',').map((s) => s.trim()).filter(Boolean));
export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function idempotencyKeyOf(req) {
  const key = req.get('idempotency-key');
  if (!key) return undefined;
  if (!/^[\w-]{8,100}$/.test(key)) throw Object.assign(new Error('Invalid Idempotency-Key header.'), { status: 400, expose: true });
  return key;
}
