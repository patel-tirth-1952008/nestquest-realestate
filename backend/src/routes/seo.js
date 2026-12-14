/**
 * robots.txt and sitemap.xml. The sitemap lists the *frontend's* public URLs (home, listings
 * page, every available property). The Vercel frontend proxies /sitemap.xml here so search engines
 * find it on the site's own domain.
 */
import { Router } from 'express';
import config from '../config.js';
import { Property } from '../models/Property.js';
import { cache } from '../lib/cache.js';

const router = Router();
const xmlEscape = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);

router.get('/robots.txt', (_req, res) => {
  // The API itself should not be indexed; the frontend serves its own robots.txt.
  res.type('text/plain').set('Cache-Control', 'public, max-age=86400').send('User-agent: *\nDisallow: /api/\n');
});

router.get('/sitemap.xml', async (_req, res) => {
  let xml = cache.get('sitemap');
  if (!xml) {
    const site = config.siteUrl;
    const props = await Property.find({ status: 'available' }).select('slug updatedAt').sort({ updatedAt: -1 }).limit(45_000).lean();
    const urls = [
      { loc: `${site}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${site}/properties`, changefreq: 'hourly', priority: '0.9' },
      ...props.map((p) => ({ loc: `${site}/properties/${p.slug}`, lastmod: p.updatedAt.toISOString(), changefreq: 'weekly', priority: '0.7' })),
    ];
    xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls
        .map((u) => `  <url><loc>${xmlEscape(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}<changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`)
        .join('\n') +
      '\n</urlset>\n';
    cache.set('sitemap', xml);
  }
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(xml);
});

export default router;
