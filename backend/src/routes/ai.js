/**
 * Module 5 (optional): AI Property Hub. Off unless AI_HUB_ENABLED=true.
 * The caller's Firecrawl key arrives in the X-Firecrawl-Key header on every request and is used
 * for that request only: never stored, logged or echoed back. An Anthropic key may be sent the
 * same way (X-Anthropic-Key); otherwise the server's ANTHROPIC_API_KEY is used if configured,
 * and without either the results are ranked by a keyword + budget heuristic.
 */
import { Router } from 'express';
import config from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { validate, z } from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimiters.js';
import { badRequest, notFound } from '../lib/httpError.js';
import { runHub } from '../ai/hub.js';
import { PROPERTY_TYPES } from '../models/Property.js';

const router = Router();

router.use((req, _res, next) => {
  if (!config.ai.enabled) throw notFound('The AI Property Hub is not enabled on this server.');
  next();
});

router.get('/status', (_req, res) => {
  res.json({ enabled: true, serverModelKey: Boolean(config.ai.anthropicApiKey), model: config.ai.model });
});

const keyHeader = (req, name, { required }) => {
  const v = String(req.get(name) || '').trim();
  if (!v) {
    if (required) throw badRequest(`Add your Firecrawl API key (sent in the ${name} header).`);
    return undefined;
  }
  if (v.length < 10 || v.length > 200 || /\s/.test(v)) throw badRequest(`The key in ${name} doesn't look valid.`);
  return v;
};

router.post(
  '/search',
  requireAuth,
  aiLimiter,
  validate({
    body: z.object({
      query: z.string().trim().min(3, 'Describe what you are looking for (at least 3 characters).').max(200),
      city: z.string().trim().max(60).optional().default(''),
      budgetMax: z.coerce.number().int().min(100_000).max(10_000_000_000).optional(),
      propertyType: z.enum(['any', ...PROPERTY_TYPES]).optional().default('any'),
    }),
  }),
  async (req, res) => {
    const firecrawlKey = keyHeader(req, 'x-firecrawl-key', { required: true });
    const anthropicKey = keyHeader(req, 'x-anthropic-key', { required: false });
    const result = await runHub(req.body, { firecrawlKey, anthropicKey });
    res.set('Cache-Control', 'no-store').json(result);
  },
);

export default router;
