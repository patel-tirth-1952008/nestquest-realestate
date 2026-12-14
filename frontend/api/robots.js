// Vercel serverless function: robots.txt that points crawlers at this domain's sitemap.
export default function handler(req, res) {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400');
  res.status(200).send(
    ['User-agent: *', 'Allow: /', 'Disallow: /dashboard', 'Disallow: /login', 'Disallow: /register', 'Disallow: /reset-password', 'Disallow: /appointments/', '', `Sitemap: https://${host}/sitemap.xml`, ''].join('\n'),
  );
}
