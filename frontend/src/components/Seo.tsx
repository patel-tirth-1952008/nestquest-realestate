import { SITE_URL } from '../lib/api';

interface SeoProps {
  title?: string;
  description?: string;
  image?: string;
  path?: string;
  noindex?: boolean;
  jsonLd?: Record<string, unknown>;
}

const DEFAULT_DESC = 'Find verified apartments, villas, independent houses and plots for sale across India. Filter by price, location and size, then book a free site visit.';

/**
 * Per-page SEO tags. React 19 hoists <title>, <meta> and <link> into <head> automatically.
 */
export function Seo({ title, description = DEFAULT_DESC, image, path, noindex, jsonLd }: SeoProps) {
  const full = title ? `${title} · NestQuest` : 'NestQuest · Homes, villas & plots for sale across India';
  const url = path !== undefined ? `${SITE_URL}${path}` : undefined;
  return (
    <>
      <title>{full}</title>
      <meta name="description" content={description} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}
      {url && <link rel="canonical" href={url} />}
      <meta property="og:title" content={full} />
      <meta property="og:description" content={description} />
      {url && <meta property="og:url" content={url} />}
      {image && <meta property="og:image" content={image} />}
      <meta name="twitter:title" content={full} />
      <meta name="twitter:description" content={description} />
      {image && <meta name="twitter:image" content={image} />}
      {jsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      )}
    </>
  );
}
