/**
 * Central configuration. Every environment variable is read here (and only here), validated,
 * and exposed as a frozen object. In production, missing critical secrets stop the boot with a
 * clear message instead of failing later on the first request.
 */
import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const env = process.env;
const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));
const int = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
const list = (v) => String(v || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);

const nodeEnv = env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

const frontendUrls = list(env.FRONTEND_URL || (isProd ? '' : 'http://localhost:5180,http://127.0.0.1:5180'));

const config = {
  nodeEnv,
  isProd,
  isTest,
  port: int(env.PORT, 5050),
  mongoUri: env.MONGODB_URI || '',
  dbName: env.MONGODB_DB || 'nestquest',

  /** Allowed browser origins (CORS allow-list). The first one is the canonical site URL. */
  frontendUrls,
  siteUrl: frontendUrls[0] || 'http://localhost:5180',

  jwt: {
    secret: env.JWT_SECRET || (isProd ? '' : 'dev-only-insecure-jwt-secret-change-me-0123456789'),
    expiresIn: env.JWT_EXPIRES_IN || '7d',
    issuer: 'nestquest-api',
  },
  bcryptRounds: int(env.BCRYPT_ROUNDS, isTest ? 4 : 12),
  resetTokenTtlMinutes: int(env.RESET_TOKEN_TTL_MINUTES, 30),

  /** Number of reverse-proxy hops to trust for req.ip (Render = 1). */
  trustProxy: int(env.TRUST_PROXY, isProd ? 1 : 0),
  /** Header the edge proxy overwrites with the visitor IP (Render sits behind Cloudflare). */
  clientIpHeader: (env.CLIENT_IP_HEADER || '').toLowerCase(),
  rateLimitDisabled: bool(env.RATE_LIMIT_DISABLED, false),

  mail: {
    from: env.MAIL_FROM || 'NestQuest <no-reply@nestquest.local>',
    smtp: {
      host: env.SMTP_HOST || '',
      port: int(env.SMTP_PORT, 587),
      secure: bool(env.SMTP_SECURE, false),
      user: env.SMTP_USER || '',
      pass: env.SMTP_PASS || '',
    },
    brevoApiKey: env.BREVO_API_KEY || '',
    /** Brevo's free plan sends 300/day. Routine mail stops at this cap; password resets get a little headroom. */
    dailyLimit: int(env.MAIL_DAILY_LIMIT, 250),
  },

  imagekit: {
    publicKey: env.IMAGEKIT_PUBLIC_KEY || '',
    privateKey: env.IMAGEKIT_PRIVATE_KEY || '',
    urlEndpoint: env.IMAGEKIT_URL_ENDPOINT || '',
    folder: env.IMAGEKIT_FOLDER || '/nestquest/properties',
  },
  maxImagesPerProperty: 4,
  maxImageBytes: int(env.MAX_IMAGE_MB, 5) * 1024 * 1024,

  /** Seed demo data on boot when the database has no properties (handy for a fresh Atlas DB). */
  demoMode: bool(env.DEMO_MODE, false),

  ai: {
    enabled: bool(env.AI_HUB_ENABLED, false),
    anthropicApiKey: env.ANTHROPIC_API_KEY || '',
    model: env.AI_MODEL || 'claude-opus-5-5',
    firecrawlBaseUrl: env.FIRECRAWL_BASE_URL || 'https://api.firecrawl.dev',
  },
};

export function assertProductionConfig() {
  if (!config.isProd) return;
  const missing = [];
  if (!config.mongoUri) missing.push('MONGODB_URI');
  if (!config.jwt.secret || config.jwt.secret.length < 32) missing.push('JWT_SECRET (at least 32 characters)');
  if (!config.frontendUrls.length) missing.push('FRONTEND_URL');
  if (missing.length) {
    throw new Error(`Missing required environment variables for production: ${missing.join(', ')}`);
  }
  if (!config.imagekit.privateKey) {
    console.warn('[config] IMAGEKIT_PRIVATE_KEY is not set: image uploads will be refused in production.');
  }
}

export default Object.freeze(config);
