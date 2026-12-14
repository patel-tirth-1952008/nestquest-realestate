// Vercel serverless function: serves /sitemap.xml on the site's own domain by proxying the API's
// dynamic sitemap (which lists every property page). Cached at Vercel's edge for an hour.
export default async function handler(req, res) {
  const api = (process.env.SITEMAP_API_URL || process.env.VITE_API_URL || '').replace(/\/+$/, '');
  if (!api) {
    res.status(500).send('SITEMAP_API_URL / VITE_API_URL is not configured');
    return;
  }
  try {
    const upstream = await fetch(`${api}/sitemap.xml`, { signal: AbortSignal.timeout(20000) });
    const xml = await upstream.text();
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.status(upstream.ok ? 200 : 502).send(xml);
  } catch {
    res.status(502).send('Sitemap temporarily unavailable');
  }
}
