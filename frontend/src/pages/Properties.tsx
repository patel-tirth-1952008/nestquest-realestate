import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { SlidersHorizontal, X } from 'lucide-react';
import clsx from 'clsx';
import { Seo } from '../components/Seo';
import { PropertyCard, PropertyCardSkeleton } from '../components/PropertyCard';
import { Pagination } from '../components/Pagination';
import { EmptyState, ErrorState } from '../components/ui';
import { useMeta, useProperties } from '../lib/queries';
import { errorMessage } from '../lib/api';
import { FURNISHING_LABELS, POPULAR_CITIES, TYPE_LABELS, TYPE_PLURALS } from '../lib/format';
import { useDialog } from '../lib/useDialog';
import type { PropertyType } from '../lib/types';

const PRICE_STEPS = [
  { v: '', l: 'Any' }, { v: '2500000', l: '₹25 L' }, { v: '5000000', l: '₹50 L' }, { v: '7500000', l: '₹75 L' }, { v: '10000000', l: '₹1 Cr' },
  { v: '20000000', l: '₹2 Cr' }, { v: '50000000', l: '₹5 Cr' }, { v: '100000000', l: '₹10 Cr' },
];
const FILTER_KEYS = ['location', 'city', 'type', 'minPrice', 'maxPrice', 'minArea', 'maxArea', 'bedrooms', 'furnishing', 'q'] as const;

/** Text inputs update the URL after the user stops typing, so we don't fire a request per keystroke. */
function useDebounced<T>(value: T, ms = 400) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function Properties() {
  const [params, setParams] = useSearchParams();
  const [drawer, setDrawer] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  useDialog(drawerRef, drawer, () => setDrawer(false));
  const meta = useMeta();

  // The URL is the single source of truth for filters (shareable, back-button friendly).
  const query = useMemo(() => {
    const q: Record<string, string> = {};
    params.forEach((v, k) => {
      if (v) q[k] = v;
    });
    // A hand-edited or old shared link may have min > max: swap rather than show an error.
    for (const [lo, hi] of [['minPrice', 'maxPrice'], ['minArea', 'maxArea']]) {
      if (q[lo] && q[hi] && Number(q[lo]) > Number(q[hi])) [q[lo], q[hi]] = [q[hi], q[lo]];
    }
    return q;
  }, [params]);
  const { data, isLoading, isFetching, isError, error, refetch } = useProperties(query);

  const update = (patch: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    if (resetPage) next.delete('page');
    setParams(next, { replace: false });
  };

  const [location, setLocation] = useState(params.get('location') ?? '');
  const debouncedLocation = useDebounced(location);
  useEffect(() => {
    if ((params.get('location') ?? '') !== debouncedLocation) update({ location: debouncedLocation });
  }, [debouncedLocation]);
  // Back/forward or "clear filters" changed the URL: reflect it in the box (but never clobber typing in progress).
  useEffect(() => {
    const fromUrl = params.get('location') ?? '';
    if (fromUrl !== debouncedLocation) setLocation(fromUrl);
  }, [params]);

  const types = (params.get('type') ?? '').split(',').filter(Boolean);
  const toggleType = (t: string) => update({ type: (types.includes(t) ? types.filter((x) => x !== t) : [...types, t]).join(',') });
  const activeCount = FILTER_KEYS.filter((k) => params.get(k)).length;
  const page = Number(params.get('page') || 1);

  const what = types.length === 1 ? (TYPE_PLURALS[types[0] as PropertyType] ?? 'Properties') : 'Properties';
  const where = params.get('city') || params.get('location');
  const heading = `${what} for sale in ${where ? where.replace(/\b\w/g, (c) => c.toUpperCase()) : 'India'}`;
  const minPrice = Number(params.get('minPrice') || 0);
  const maxPrice = Number(params.get('maxPrice') || 0);

  // Rendered twice (desktop sidebar + mobile drawer), so every id gets a per-copy prefix.
  const filters = (px: string) => (
    <div className="space-y-6">
      <div>
        <label className="label" htmlFor={`${px}-location`}>Location</label>
        <input id={`${px}-location`} className="input" placeholder="City, locality, PIN" value={location} onChange={(e) => setLocation(e.target.value)} list={`${px}-cities`} />
        <datalist id={`${px}-cities`}>{(meta.data?.cities.map((c) => c.name) ?? POPULAR_CITIES).map((c) => <option key={c} value={c} />)}</datalist>
        {params.get('city') && (
          <button onClick={() => update({ city: null })} className="chip mt-2 bg-emerald-50 text-emerald-800 hover:bg-emerald-100">
            City: {params.get('city')} <X className="size-3" />
          </button>
        )}
      </div>

      <fieldset>
        <legend className="label">Property type</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(TYPE_LABELS).map(([v, l]) => (
            <button
              type="button"
              key={v}
              onClick={() => toggleType(v)}
              aria-pressed={types.includes(v)}
              className={clsx('rounded-full border px-3 py-1.5 text-xs font-medium transition', types.includes(v) ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300')}
            >
              {l}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">Budget</legend>
        <div className="grid grid-cols-2 gap-2">
          <select className="input" aria-label="Minimum price" value={params.get('minPrice') ?? ''} onChange={(e) => update({ minPrice: e.target.value })}>
            {PRICE_STEPS.map((p) => <option key={p.l} value={p.v} disabled={Boolean(p.v && maxPrice && Number(p.v) > maxPrice)}>{p.v ? `Min ${p.l}` : 'No min'}</option>)}
          </select>
          <select className="input" aria-label="Maximum price" value={params.get('maxPrice') ?? ''} onChange={(e) => update({ maxPrice: e.target.value })}>
            {PRICE_STEPS.map((p) => <option key={p.l} value={p.v} disabled={Boolean(p.v && minPrice && Number(p.v) < minPrice)}>{p.v ? `Max ${p.l}` : 'No max'}</option>)}
          </select>
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">Area (sq ft)</legend>
        <div className="grid grid-cols-2 gap-2">
          <input className="input" type="number" min={0} inputMode="numeric" placeholder="Min" aria-label="Minimum area" defaultValue={params.get('minArea') ?? ''} key={`minA-${params.get('minArea')}`} onBlur={(e) => update({ minArea: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && update({ minArea: (e.target as HTMLInputElement).value })} />
          <input className="input" type="number" min={0} inputMode="numeric" placeholder="Max" aria-label="Maximum area" defaultValue={params.get('maxArea') ?? ''} key={`maxA-${params.get('maxArea')}`} onBlur={(e) => update({ maxArea: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && update({ maxArea: (e.target as HTMLInputElement).value })} />
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">Bedrooms</legend>
        <div className="grid grid-cols-5 gap-1.5">
          {['', '1', '2', '3', '4'].map((b) => (
            <button
              key={b || 'any'}
              type="button"
              onClick={() => update({ bedrooms: b })}
              aria-pressed={(params.get('bedrooms') ?? '') === b}
              className={clsx('rounded-lg border py-2 text-xs font-semibold transition', (params.get('bedrooms') ?? '') === b ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300')}
            >
              {b ? `${b}+` : 'Any'}
            </button>
          ))}
        </div>
      </fieldset>

      <div>
        <label className="label" htmlFor={`${px}-furn`}>Furnishing</label>
        <select id={`${px}-furn`} className="input" value={params.get('furnishing') ?? ''} onChange={(e) => update({ furnishing: e.target.value })}>
          <option value="">Any</option>
          {Object.entries(FURNISHING_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      {activeCount > 0 && (
        <button className="btn-ghost w-full text-rose-600 hover:bg-rose-50" onClick={() => (setLocation(''), setParams(new URLSearchParams()))}>
          Clear all filters
        </button>
      )}
    </div>
  );

  return (
    <div className="container-page py-10">
      <Seo title={heading} description={`${data?.total ?? ''} ${heading.toLowerCase()} on NestQuest. Filter by price, size and bedrooms and book a free site visit.`} path={`/properties${params.size ? `?${params}` : ''}`} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{heading}</h1>
          <p className="mt-1 text-slate-500" aria-live="polite">
            {isLoading ? 'Loading homes…' : `${data?.total ?? 0} ${data?.total === 1 ? 'property' : 'properties'} found`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-secondary lg:hidden" onClick={() => setDrawer(true)}>
            <SlidersHorizontal className="size-4" /> Filters {activeCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-emerald-700 text-xs text-white">{activeCount}</span>}
          </button>
          <select className="input w-auto" aria-label="Sort by" value={params.get('sort') ?? 'newest'} onChange={(e) => update({ sort: e.target.value === 'newest' ? null : e.target.value })}>
            <option value="newest">Newest first</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
            <option value="area-desc">Largest first</option>
          </select>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[17rem_1fr]">
        <aside className="hidden lg:block">
          <div className="card sticky top-24 p-5">{filters('fd')}</div>
        </aside>

        <section aria-label="Results" className={clsx('transition-opacity', isFetching && !isLoading && 'opacity-60')}>
          {isError ? (
            <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
          ) : isLoading ? (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <PropertyCardSkeleton key={i} />)}</div>
          ) : data && data.items.length ? (
            <>
              <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {data.items.map((p, i) => <PropertyCard key={p.id} property={p} index={i} />)}
              </div>
              <Pagination page={page} totalPages={data.totalPages} onChange={(p) => (update({ page: String(p) }, false), window.scrollTo({ top: 0, behavior: 'smooth' }))} />
            </>
          ) : (
            <EmptyState title="No properties match these filters" action={<button className="btn-primary" onClick={() => (setLocation(''), setParams(new URLSearchParams()))}>Clear filters</button>}>
              Try widening your budget, removing a filter or searching a nearby locality.
            </EmptyState>
          )}
        </section>
      </div>

      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-slate-950/40" onClick={() => setDrawer(false)} />
            <motion.div ref={drawerRef} role="dialog" aria-modal="true" aria-label="Filters" className="absolute inset-y-0 right-0 flex w-[min(22rem,90vw)] flex-col bg-white shadow-2xl" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}>
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <h2 className="font-semibold">Filters</h2>
                <button onClick={() => setDrawer(false)} className="rounded-lg p-1.5 hover:bg-slate-100" aria-label="Close filters"><X className="size-5" /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-5">{filters('fm')}</div>
              <div className="border-t border-slate-100 p-4">
                <button className="btn-primary w-full" onClick={() => setDrawer(false)}>Show {data?.total ?? ''} results</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
