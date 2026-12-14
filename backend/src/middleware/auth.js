import jwt from 'jsonwebtoken';
import config from '../config.js';
import { User } from '../models/User.js';
import { unauthorized } from '../lib/httpError.js';

export function signToken(user) {
  return jwt.sign({ tv: user.tokenVersion ?? 0 }, config.jwt.secret, {
    subject: user._id.toString(),
    expiresIn: config.jwt.expiresIn,
    issuer: config.jwt.issuer,
    algorithm: 'HS256',
  });
}

async function userFromRequest(req) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  let payload;
  try {
    payload = jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'], issuer: config.jwt.issuer });
  } catch {
    throw unauthorized('Your session has expired. Please log in again.');
  }
  const user = await User.findById(payload.sub);
  // Token issued before a password reset/change, or for a deleted account.
  if (!user || (user.tokenVersion ?? 0) !== payload.tv) throw unauthorized('Your session has expired. Please log in again.');
  return user;
}

/** 401 unless a valid Bearer token is sent. Sets req.user. */
export async function requireAuth(req, _res, next) {
  const user = await userFromRequest(req);
  if (!user) throw unauthorized();
  req.user = user;
  next();
}

/** Sets req.user when a valid token is present; anonymous otherwise. An invalid token is still a 401. */
export async function optionalAuth(req, _res, next) {
  req.user = await userFromRequest(req);
  next();
}
