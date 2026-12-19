import { useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { Bath, BedDouble, Building2, MapPin, Ruler } from 'lucide-react';
import type { Property } from '../lib/types';
import { formatArea, formatPriceShort, TYPE_LABELS } from '../lib/format';
import { imageUrl } from '../lib/api';
import { SaveButton } from './SaveButton';

interface ImgProps {
  src?: string | null;
  alt: string;
  /** Largest width this image is ever shown at, in CSS px (the srcset covers 0.5x to 2x of it). */
  width?: number;
  /** The real rendered width, e.g. "(min-width: 1024px) 33vw, 100vw": lets the browser pick a small file. */
  sizes?: string;
  /** For the page's main (LCP) image: load immediately at high priority. */
  priority?: boolean;
  className?: string;
}

export function PropertyImg({ src, alt, width = 800, sizes, priority, className }: ImgProps) {
  const [failed, setFailed] = useState(false);
  if (!src || failed)
    return (
      <div role="img" className={`grid place-items-center bg-gradient-to-br from-emerald-50 to-slate-100 text-emerald-700/50 ${className ?? ''}`} aria-label={alt}>
        <Building2 className="size-10" />
      </div>
    );
  return (
    <img
      src={imageUrl(src, width)}
      srcSet={`${imageUrl(src, Math.round(width / 2))} ${Math.round(width / 2)}w, ${imageUrl(src, width)} ${width}w, ${imageUrl(src, width * 2)} ${width * 2}w`}
      sizes={sizes ?? `(max-width: 640px) 100vw, ${width}px`}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function PropertyCard({ property, index = 0 }: { property: Property; index?: number }) {
  const p = property;
  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.45, delay: Math.min(index, 8) * 0.05, ease: [0.22, 1, 0.36, 1] }}
      className="group card relative overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-lift"
    >
      <Link to={`/properties/${p.slug}`} className="block rounded-2xl focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 focus-visible:outline-none" aria-label={`${p.title}, ${formatPriceShort(p.price)}`}>
        <div className="relative aspect-[4/3] overflow-hidden">
          <PropertyImg src={p.images[0]?.url} alt={p.title} width={480} sizes="(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw" className="size-full object-cover transition duration-700 group-hover:scale-105" />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/60 to-transparent" />
          <span className="chip absolute top-3 left-3 bg-white/90 text-slate-800 backdrop-blur">{TYPE_LABELS[p.type]}</span>
          {p.status === 'sold' && <span className="chip absolute top-3 right-14 bg-rose-600 text-white">Sold</span>}
          <p className="absolute bottom-3 left-4 font-display text-2xl font-bold text-white drop-shadow">{formatPriceShort(p.price)}</p>
          {p.pricePerSqft && <p className="absolute right-4 bottom-4 text-xs font-medium text-white/85">₹{p.pricePerSqft.toLocaleString('en-IN')}/sq ft</p>}
        </div>
        <div className="p-4">
          <h3 className="line-clamp-1 font-semibold text-slate-900 transition group-hover:text-emerald-700">{p.title}</h3>
          <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
            <MapPin className="size-3.5 shrink-0" />
            <span className="line-clamp-1">
              {p.location.locality}, {p.location.city}
            </span>
          </p>
          <div className="mt-3 flex items-center gap-4 border-t border-slate-100 pt-3 text-sm text-slate-600">
            {p.bedrooms > 0 && (
              <span className="flex items-center gap-1.5" title="Bedrooms">
                <BedDouble className="size-4 text-emerald-700" /> {p.bedrooms} BHK
              </span>
            )}
            {p.bathrooms > 0 && (
              <span className="flex items-center gap-1.5" title="Bathrooms">
                <Bath className="size-4 text-emerald-700" /> {p.bathrooms}
              </span>
            )}
            <span className="flex items-center gap-1.5" title="Area">
              <Ruler className="size-4 text-emerald-700" /> {formatArea(p.areaSqft)}
            </span>
          </div>
        </div>
      </Link>
      {/* Outside the link: a button nested in a link is invalid HTML and confuses screen readers. */}
      <div className="absolute top-3 right-3">
        <SaveButton property={p} />
      </div>
    </motion.article>
  );
}

export function PropertyCardSkeleton() {
  return (
    <div className="card overflow-hidden" aria-hidden>
      <div className="skeleton aspect-[4/3] rounded-none" />
      <div className="space-y-3 p-4">
        <div className="skeleton h-4 w-3/4" />
        <div className="skeleton h-3 w-1/2" />
        <div className="skeleton h-3 w-full" />
      </div>
    </div>
  );
}
