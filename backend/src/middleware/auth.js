import jwt from 'jsonwebtoken';
import config from '../config.js';
import { User } from '../models/User.js';
import { HttpError } from '../lib/httpError.js';

export function signToken(user) {
  return jwt.sign({ tv: user.tokenVersion ?? 0 }, config.jwt.secret, {
    subject: user._id.toString(),
    expiresIn: config.jwt.expiresIn,
    issuer: config.jwt.issuer,
    algorithm: 'HS256',
  });
}

/**
 * 401s from here carry a machine-readable `code`, so the frontend only logs the user out when the
 * *session* is bad, never because some other request answered 401.
 */
const sessionExpired = () => Object.assign(new HttpError(401, 'Your session has expired. Please log in again.'), { code: 'SESSION_EXPIRED' });

/** 401 unless a valid Bearer token is sent. Sets req.user. */
export async function requireAuth(req, _res, next) {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw Object.assign(new HttpError(401, 'Please log in to continue.'), { code: 'AUTH_REQUIRED' });
  let payload;
  try {
    payload = jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'], issuer: config.jwt.issuer });
  } catch {
    throw sessionExpired();
  }
  const user = await User.findById(payload.sub);
  // Token issued before a password reset/change, or for a deleted account.
  if (!user || (user.tokenVersion ?? 0) !== payload.tv) throw sessionExpired();
  req.user = user;
  next();
}
