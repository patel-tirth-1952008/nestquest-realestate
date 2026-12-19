import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, Building, Building2, CalendarDays, Castle, House, LandPlot, MapPin, Search, ShieldCheck, Sparkles, Store } from 'lucide-react';
import { Seo } from '../components/Seo';
import { PropertyCard, PropertyCardSkeleton } from '../components/PropertyCard';
import { useMeta, useProperties } from '../lib/queries';
import { TYPE_LABELS, POPULAR_CITIES } from '../lib/format';
import type { PropertyType } from '../lib/types';
import { SITE_URL } from '../lib/api';

const BUDGETS = [
  { label: 'Any budget', value: '' },
  { label: 'Under ₹50 L', value: '5000000' },
  { label: 'Under ₹1 Cr', value: '10000000' },
  { label: 'Under ₹2 Cr', value: '20000000' },
  { label: 'Under ₹5 Cr', value: '50000000' },
];

const TYPE_ICONS: Record<PropertyType, typeof House> = { apartment: Building2, 'independent-house': House, villa: Castle, plot: LandPlot, penthouse: Building, commercial: Store };

const fadeUp = { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 } };

export default function Home() {
  const navigate = useNavigate();
  const [q, setQ] = useState({ location: '', type: '', maxPrice: '' });
  const latest = useProperties({ limit: '6', sort: 'newest' });
  const meta = useMeta();

  function search(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams(Object.entries(q).filter(([, v]) => v));
    navigate(`/properties${params.size ? `?${params}` : ''}`);
  }

  return (
    <>
      <Seo path="/" jsonLd={{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'NestQuest', potentialAction: { '@type': 'SearchAction', target: `${SITE_URL}/properties?location={location}`, 'query-input': 'required name=location' } }} />

      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-slate-950">
        <img src="https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=2000&q=80&auto=format&fit=crop" alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-45" fetchPriority="high" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-slate-950/50 via-emerald-950/50 to-slate-950/90" />
        <div className="container-page py-24 sm:py-32">
          <motion.p {...fadeUp} transition={{ duration: 0.5 }} className="chip bg-white/10 text-emerald-100 ring-1 ring-white/20 backdrop-blur">
            <Sparkles className="size-3.5 text-amber-300" /> {meta.data?.total ?? 'Hundreds of'} homes for sale across India
          </motion.p>
          <motion.h1 {...fadeUp} transition={{ duration: 0.6, delay: 0.05 }} className="mt-5 max-w-3xl text-4xl font-extrabold text-white sm:text-6xl">
            Find the home that <span className="bg-gradient-to-r from-emerald-300 to-amber-200 bg-clip-text text-transparent">fits your story.</span>
          </motion.h1>
          <motion.p {...fadeUp} transition={{ duration: 0.6, delay: 0.1 }} className="mt-5 max-w-xl text-lg text-slate-300">
            Apartments, villas, plots and offices from owners across India. Filter by budget, location and size, then book a free site visit in seconds.
          </motion.p>

          <motion.form {...fadeUp} transition={{ duration: 0.6, delay: 0.18 }} onSubmit={search} className="mt-10 grid max-w-4xl gap-2 rounded-2xl bg-white p-2 shadow-2xl shadow-emerald-950/40 sm:grid-cols-[1.4fr_1fr_1fr_auto]" role="search">
            <label className="flex items-center gap-2 rounded-xl px-3 focus-within:bg-slate-50 focus-within:ring-2 focus-within:ring-emerald-600">
              <MapPin className="size-5 shrink-0 text-emerald-700" />
              <input className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-slate-400" placeholder="City, locality or PIN code" value={q.location} onChange={(e) => setQ({ ...q, location: e.target.value })} aria-label="Location" list="home-cities" />
              <datalist id="home-cities">{POPULAR_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
            <select className="rounded-xl bg-transparent px-3 py-3 text-sm text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-600" value={q.type} onChange={(e) => setQ({ ...q, type: e.target.value })} aria-label="Property type">
              <option value="">All property types</option>
              {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select className="rounded-xl bg-transparent px-3 py-3 text-sm text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-600" value={q.maxPrice} onChange={(e) => setQ({ ...q, maxPrice: e.target.value })} aria-label="Budget">
              {BUDGETS.map((b) => <option key={b.label} value={b.value}>{b.label}</option>)}
            </select>
            <button className="btn-primary px-6 py-3">
              <Search className="size-4" /> Search
            </button>
          </motion.form>

          <motion.div {...fadeUp} transition={{ duration: 0.6, delay: 0.26 }} className="mt-6 flex flex-wrap gap-2">
            {(meta.data?.cities.length ? meta.data.cities.map((c) => c.name) : POPULAR_CITIES).slice(0, 7).map((c) => (
              <Link key={c} to={`/properties?city=${encodeURIComponent(c)}`} className="rounded-full border border-white/20 bg-white/5 px-3 py-1 text-sm text-slate-200 backdrop-blur transition hover:bg-white/15">
                {c}
              </Link>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Property types */}
      <section className="container-page -mt-10 relative z-10">
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {(Object.keys(TYPE_LABELS) as PropertyType[]).map((t, i) => {
            const Icon = TYPE_ICONS[t];
            return (
              <motion.div key={t} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.05 }}>
                <Link to={`/properties?type=${t}`} className="card group flex flex-col items-center gap-2 px-2 py-5 text-center transition hover:-translate-y-1 hover:border-emerald-200 hover:shadow-lift">
                  <span className="grid size-11 place-items-center rounded-xl bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-700 group-hover:text-white">
                    <Icon className="size-5" />
                  </span>
                  <span className="text-xs font-semibold text-slate-700 sm:text-sm">{TYPE_LABELS[t]}</span>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Latest */}
      <section className="container-page mt-20">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold tracking-wide text-emerald-700 uppercase">Just listed</p>
            <h2 className="mt-1 text-3xl font-bold">Fresh homes on NestQuest</h2>
          </div>
          <Link to="/properties" className="hidden items-center gap-1 text-sm font-semibold text-emerald-700 hover:gap-2 sm:flex transition-all">
            View all <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {latest.isLoading ? Array.from({ length: 6 }, (_, i) => <PropertyCardSkeleton key={i} />) : latest.data?.items.map((p, i) => <PropertyCard key={p.id} property={p} index={i} />)}
        </div>
        <Link to="/properties" className="btn-secondary mt-8 w-full sm:hidden">View all properties</Link>
      </section>

      {/* How it works */}
      <section className="container-page mt-24">
        <div className="text-center">
          <p className="text-sm font-semibold tracking-wide text-emerald-700 uppercase">How it works</p>
          <h2 className="mt-1 text-3xl font-bold">From search to site visit in three steps</h2>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            { icon: Search, title: 'Search & filter', text: 'Narrow down by city, budget, property type, size and bedrooms. Every filter lives in the URL, so you can share your search.' },
            { icon: CalendarDays, title: 'Book a visit', text: 'Pick a date and time that suits you. No account needed: we email you a confirmation and a cancel link.' },
            { icon: ShieldCheck, title: 'Meet the owner', text: 'Owners confirm visits from their dashboard. Your contact details are only shared with the owner of that listing.' },
          ].map((s, i) => (
            <motion.div key={s.title} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }} className="card p-7">
              <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-white shadow-lg shadow-emerald-900/20">
                <s.icon className="size-6" />
              </span>
              <h3 className="mt-5 text-lg font-semibold">{i + 1}. {s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.text}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="container-page mt-24">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-900 to-slate-950 px-8 py-14 text-center sm:px-16">
          <div className="absolute -top-24 -right-24 size-72 rounded-full bg-emerald-500/20 blur-3xl" />
          <div className="absolute -bottom-24 -left-24 size-72 rounded-full bg-amber-400/10 blur-3xl" />
          <h2 className="relative text-3xl font-bold text-white sm:text-4xl">Selling a property?</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-emerald-100">List it free with up to 4 photos and start getting site-visit requests from serious buyers today.</p>
          <Link to="/properties/new" className="btn relative mt-8 bg-white px-6 py-3 text-emerald-900 hover:bg-emerald-50">
            List your property <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>
    </>
  );
}
