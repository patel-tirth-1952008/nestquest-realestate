import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { Bot, ExternalLink, KeyRound, Lock, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Seo } from '../components/Seo';
import { EmptyState, Input, Select, Spinner } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { formatPriceShort, POPULAR_CITIES, TYPE_LABELS } from '../lib/format';
import type { AiSearchResponse } from '../lib/types';

const KEY_STORE = 'nq_firecrawl_key';

/**
 * Module 5 (optional): search the open web for listings, drop rentals and duplicates, rank with AI.
 * Your Firecrawl key stays in this browser tab (sessionStorage) and is sent only as a request header.
 */
export default function AiHub() {
  const [key, setKey] = useState(() => sessionStorage.getItem(KEY_STORE) ?? '');
  const [brief, setBrief] = useState({ query: '', city: '', budgetMax: '', propertyType: 'any' });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AiSearchResponse | null>(null);

  async function search(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!key.trim()) return toast.error('Paste your Firecrawl API key first.');
    sessionStorage.setItem(KEY_STORE, key.trim());
    setBusy(true);
    setResult(null);
    try {
      const body = { query: brief.query, city: brief.city, propertyType: brief.propertyType, ...(brief.budgetMax ? { budgetMax: Number(brief.budgetMax) } : {}) };
      const { data } = await api.post<AiSearchResponse>('/ai/search', body, { headers: { 'X-Firecrawl-Key': key.trim() }, timeout: 180_000 });
      setResult(data);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container-page max-w-5xl py-10">
      <Seo title="AI Property Hub" noindex />
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-emerald-600 text-white shadow-lg"><Sparkles className="size-6" /></span>
        <div>
          <h1 className="text-3xl font-bold">AI Property Hub</h1>
          <p className="text-slate-500">Search listings across the web. Rentals and duplicates are removed, the rest ranked by AI against your brief.</p>
        </div>
      </div>

      <form onSubmit={search} className="card mt-8 space-y-4 p-6">
        <div className="relative">
          <Input label="Your Firecrawl API key" type="password" autoComplete="off" placeholder="fc-…" value={key} onChange={(e) => setKey(e.target.value)} hint="Bring your own key: it stays in this browser tab and is sent only with your search. We never store it." />
          <KeyRound className="absolute top-9 right-3 size-4 text-slate-400" />
        </div>
        <Input label="What are you looking for?" placeholder="e.g. 3 BHK apartment near metro with parking" value={brief.query} onChange={(e) => setBrief({ ...brief, query: e.target.value })} required minLength={3} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="City" list="ai-cities" value={brief.city} onChange={(e) => setBrief({ ...brief, city: e.target.value })} />
          <datalist id="ai-cities">{POPULAR_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
          <Input label="Max budget (₹)" type="number" min={100000} value={brief.budgetMax} onChange={(e) => setBrief({ ...brief, budgetMax: e.target.value })} hint={Number(brief.budgetMax) ? formatPriceShort(Number(brief.budgetMax)) : undefined} />
          <Select label="Type" value={brief.propertyType} onChange={(e) => setBrief({ ...brief, propertyType: e.target.value })}>
            <option value="any">Any</option>
            {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>
        <div className="flex items-center justify-between gap-4">
          <p className="flex items-center gap-1.5 text-xs text-slate-500"><Lock className="size-3.5" /> Logged-in users only · 20 searches per hour</p>
          <button className="btn-primary px-6" disabled={busy}>{busy ? <Spinner /> : <Bot className="size-4" />} {busy ? 'Searching the web…' : 'Search & rank'}</button>
        </div>
      </form>

      {busy && (
        <div className="mt-8 space-y-3" aria-live="polite">
          {['Searching listing sites', 'Removing rentals and duplicates', 'Reading listing pages', 'Ranking against your brief'].map((s, i) => (
            <motion.p key={s} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 1.2 }} className="flex items-center gap-2 text-sm text-slate-600">
              <Spinner className="size-4 text-emerald-600" /> {s}…
            </motion.p>
          ))}
        </div>
      )}

      {result && (
        <section className="mt-10">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <span className="chip bg-emerald-50 text-emerald-800">{result.ranking.method === 'ai' ? `Ranked by ${result.ranking.model}` : 'Ranked by keyword & budget match'}</span>
            <span>{result.stats.found} found · {result.stats.duplicatesRemoved} duplicates · {result.stats.rentalsRemoved} rentals removed · {result.stats.scraped} pages read</span>
          </div>
          {result.results.length ? (
            <ol className="mt-4 space-y-3">
              {result.results.map((r, i) => (
                <motion.li key={r.url} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="card flex gap-4 p-5">
                  <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-emerald-50 font-display text-xl font-bold text-emerald-800" title="Match score">{r.score}</div>
                  <div className="min-w-0 flex-1">
                    <a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 font-semibold hover:text-emerald-700">
                      {r.title} <ExternalLink className="size-3.5" />
                    </a>
                    <p className="text-xs text-slate-400">{r.source}</p>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600">{r.snippet}</p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {r.priceInr && <span className="chip bg-slate-100 text-slate-700">{formatPriceShort(r.priceInr)}</span>}
                      {r.bedrooms && <span className="chip bg-slate-100 text-slate-700">{r.bedrooms} BHK</span>}
                      {r.areaSqft && <span className="chip bg-slate-100 text-slate-700">{r.areaSqft} sq ft</span>}
                      {r.locality && <span className="chip bg-slate-100 text-slate-700">{r.locality}</span>}
                    </div>
                    {r.reason && <p className="mt-2 text-sm text-emerald-800"><Sparkles className="mr-1 inline size-3.5" />{r.reason}</p>}
                  </div>
                </motion.li>
              ))}
            </ol>
          ) : (
            <div className="mt-4"><EmptyState title="No for-sale listings matched">Try a broader description or another city.</EmptyState></div>
          )}
        </section>
      )}
    </div>
  );
}
