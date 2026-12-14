/**
 * The real visitor IP, used for rate limiting.
 *
 * Behind a CDN / load balancer the TCP peer is a proxy, not the visitor. Two ways to get the real
 * address:
 *   - CLIENT_IP_HEADER: a header the edge proxy *overwrites* with the visitor IP, e.g.
 *     `cf-connecting-ip` (Render is fronted by Cloudflare). Only set this when every request is
 *     guaranteed to pass through that proxy, otherwise clients could spoof it.
 *   - Otherwise Express's req.ip, which honours TRUST_PROXY (number of proxy hops to trust).
 */
import net from 'node:net';
import { ipKeyGenerator } from 'express-rate-limit';
import config from '../config.js';

export function clientIp(req) {
  if (req._clientIp) return req._clientIp;
  let ip = null;
  if (config.clientIpHeader) {
    const first = String(req.get(config.clientIpHeader) || '').split(',')[0].trim();
    if (first && net.isIP(first)) ip = first;
  }
  if (!ip) ip = req.ip || req.socket?.remoteAddress || 'unknown';
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  req._clientIp = ip;
  return ip;
}

/** Rate-limit key: IPv4 as-is; IPv6 grouped by /56 so one host can't rotate through its block. */
export function clientKey(req) {
  const ip = clientIp(req);
  return net.isIP(ip) ? ipKeyGenerator(ip) : ip;
}
