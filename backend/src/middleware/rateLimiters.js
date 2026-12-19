import { rateLimit } from 'express-rate-limit';
import config from '../config.js';
import { clientKey } from '../lib/clientIp.js';

const make = (windowMs, limit, message, extra = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: clientKey,
    skip: () => config.rateLimitDisabled,
    message: { error: message },
    ...extra,
  });

/** Whole API: generous, just stops floods. */
export const apiLimiter = make(15 * 60 * 1000, 600, 'Too many requests. Please slow down and try again in a few minutes.');
/** Login / register: brute-force protection. Successful logins don't count. */
export const authLimiter = make(15 * 60 * 1000, 20, 'Too many attempts. Please wait 15 minutes and try again.', { skipSuccessfulRequests: true });
/** Password-reset emails: stops using us to spam someone's inbox. */
export const emailLimiter = make(60 * 60 * 1000, 5, 'Too many reset requests. Please try again in an hour.');
/** Viewing requests (guests included). */
export const bookingLimiter = make(15 * 60 * 1000, 15, 'Too many viewing requests. Please try again later.');
/** Listing writes (uploads are expensive). */
export const writeLimiter = make(60 * 60 * 1000, 60, 'Too many changes in a short time. Please try again later.');
/** AI hub: each call fans out to several paid API requests. Keyed per account (runs after requireAuth), not per IP. */
export const aiLimiter = make(60 * 60 * 1000, 20, 'AI search limit reached. Please try again in an hour.', {
  keyGenerator: (req) => (req.user ? `user:${req.user._id}` : clientKey(req)),
});
