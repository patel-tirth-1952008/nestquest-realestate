import { SITE_URL } from '../lib/api';

interface SeoProps {
  title?: string;
  description?: string;
  image?: string;
  path?: string;
  noindex?: boolean;
  jsonLd?: Record<string, unknown>;
}

const DEFAULT_IMAGE = 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1200&q=80&auto=format&fit=crop';
const DEFAULT_DESC = 'Find verified apartments, villas, independent houses and plots for sale across India. Filter by price, location and size, then book a free site visit.';

/**
 * Per-page SEO tags. React 19 hoists <title>, <meta> and <link> into <head> automatically.
 */
export function Seo({ title, description = DEFAULT_DESC, image = DEFAULT_IMAGE, path, noindex, jsonLd }: SeoProps) {
  const full = title ? `${title} · NestQuest` : 'NestQuest · Homes, villas & plots for sale across India';
  const url = path !== undefined ? `${SITE_URL}${path}` : undefined;
  return (
    <>
      <title>{full}</title>
      <meta name="description" content={description} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}
      {url && <link rel="canonical" href={url} />}
      <meta property="og:type" content="website" />
      <meta property="og:title" content={full} />
      <meta property="og:description" content={description} />
      {url && <meta property="og:url" content={url} />}
      {image && <meta property="og:image" content={image} />}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={full} />
      <meta name="twitter:description" content={description} />
      {image && <meta name="twitter:image" content={image} />}
      {jsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      )}
    </>
  );
}
