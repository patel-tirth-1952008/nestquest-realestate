import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { Check, ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import clsx from 'clsx';
import { Seo } from '../components/Seo';
import { ImageUploader } from '../components/ImageUploader';
import { EmptyState, ErrorState, Input, PageLoader, Select, Spinner, Textarea } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { qk, useMeta, useProperty } from '../lib/queries';
import { api, errorMessage, fieldErrors, newIdempotencyKey } from '../lib/api';
import axios from 'axios';
import { amenityLabel, formatPriceShort, FURNISHING_LABELS, INDIAN_STATES, POPULAR_CITIES, TYPE_LABELS } from '../lib/format';
import type { Property } from '../lib/types';

const EMPTY = {
  title: '', description: '', type: 'apartment', price: '', areaSqft: '', bedrooms: '2', bathrooms: '2', furnishing: 'unfurnished',
  address: '', locality: '', city: '', state: '', pincode: '', status: 'available', amenities: [] as string[],
};
type FormState = typeof EMPTY;

const fromProperty = (p: Property): FormState => ({
  title: p.title, description: p.description, type: p.type, price: String(p.price), areaSqft: String(p.areaSqft), bedrooms: String(p.bedrooms), bathrooms: String(p.bathrooms),
  furnishing: p.furnishing, address: p.location.address, locality: p.location.locality, city: p.location.city, state: p.location.state, pincode: p.location.pincode,
  status: p.status, amenities: p.amenities,
});

export default function PropertyForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { user } = useAuth();
  const existing = useProperty(id);
  const meta = useMeta();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [form, setForm] = useState<FormState>(EMPTY);
  const [files, setFiles] = useState<File[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const idemKey = useRef(newIdempotencyKey());
  const [scrollToError, setScrollToError] = useState(0);
  // The version this form was filled from: sent back so a save from a stale tab is refused.
  const loadedVersion = useRef<number | undefined>(undefined);

  // Fill the form once, from fresh data (a refetch must not overwrite what the user is typing).
  useEffect(() => {
    if (existing.data && loadedVersion.current === undefined) {
      setForm(fromProperty(existing.data));
      loadedVersion.current = existing.data.version;
    }
  }, [existing.data]);

  // Runs after React has rendered the new error messages, so the first invalid field exists.
  useEffect(() => {
    if (!scrollToError) return;
    const el = document.querySelector<HTMLElement>('[aria-invalid="true"]');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.focus({ preventScroll: true });
  }, [scrollToError]);

  if (editing && existing.isLoading) return <PageLoader />;
  if (editing && existing.isError) return <div className="container-page py-16"><ErrorState message={errorMessage(existing.error)} /></div>;
  if (editing && existing.data && existing.data.ownerId !== user?.id)
    return (
      <div className="container-page py-16">
        <EmptyState title="You can only edit your own listings" action={<Link to="/dashboard" className="btn-primary">Go to dashboard</Link>} />
      </div>
    );
  if (editing && existing.data?.isDemo)
    return (
      <div className="container-page py-16">
        <EmptyState title="Demo listings are read-only" action={<Link to="/properties/new" className="btn-primary">List your own property</Link>}>
          Every reviewer sees the same demo data, so it can't be edited or deleted. List a property of your own to try editing.
        </EmptyState>
      </div>
    );
  const maxImages = meta.data?.maxImages ?? 4;

  const isPlot = form.type === 'plot';
  const set = (k: keyof FormState) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: '' }));
  };
  const toggleAmenity = (a: string) => setForm((f) => ({ ...f, amenities: f.amenities.includes(a) ? f.amenities.filter((x) => x !== a) : [...f.amenities, a] }));
  const imageCount = (existing.data?.images.filter((i) => !removed.includes(i.id)).length ?? 0) + files.length;

  function validate() {
    const e: Record<string, string> = {};
    if (form.title.trim().length < 5) e.title = 'Title must be at least 5 characters.';
    if (form.description.trim().length < 20) e.description = 'Describe the property in at least 20 characters.';
    if (!(Number(form.price) >= 10000)) e.price = 'Enter a price of at least ₹10,000.';
    if (!(Number(form.areaSqft) >= 50)) e.areaSqft = 'Enter the area in sq ft (at least 50).';
    if (form.locality.trim().length < 2) e.locality = 'Enter the locality.';
    if (form.city.trim().length < 2) e.city = 'Enter the city.';
    if (!form.state) e.state = 'Choose the state.';
    if (form.pincode && !/^[1-9]\d{5}$/.test(form.pincode)) e.pincode = 'Enter a valid 6-digit PIN code.';
    if (imageCount < 1) e.images = 'Add at least one photo.';
    if (imageCount > maxImages) e.images = `At most ${maxImages} photos.`;
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (busy) return;
    const local = validate();
    if (Object.keys(local).length) {
      setErrors(local);
      toast.error('Please fix the highlighted fields.');
      setScrollToError((n) => n + 1);
      return;
    }
    const fd = new FormData();
    for (const [k, v] of Object.entries(form)) {
      if (k === 'amenities') continue;
      if (isPlot && ['bedrooms', 'bathrooms', 'furnishing'].includes(k)) continue;
      if (!editing && k === 'status') continue;
      fd.append(k, String(v).trim());
    }
    if (isPlot) (fd.append('bedrooms', '0'), fd.append('bathrooms', '0'));
    // Always send the amenities list, even when empty, so unticking everything on edit is saved.
    if (form.amenities.length) form.amenities.forEach((a) => fd.append('amenities', a));
    else fd.append('amenities', '');
    removed.forEach((r) => fd.append('removeImageIds', r));
    if (editing && loadedVersion.current !== undefined) fd.append('version', String(loadedVersion.current));
    files.forEach((f) => fd.append('images', f));

    setBusy(true);
    setProgress(0);
    try {
      const cfg = { onUploadProgress: (e: { loaded: number; total?: number }) => e.total && setProgress(Math.round((e.loaded / e.total) * 100)), timeout: 120_000 };
      const { data } = editing
        ? await api.patch<{ property: Property }>(`/properties/${id}`, fd, cfg)
        : await api.post<{ property: Property }>('/properties', fd, { ...cfg, headers: { 'Idempotency-Key': idemKey.current } });
      // Put the saved listing straight into the cache (by slug and id), so the detail page and a
      // second "Edit" show what was just saved, not an older copy.
      qc.setQueryData(qk.one(data.property.slug), data.property);
      qc.setQueryData(qk.one(data.property.id), data.property);
      qc.invalidateQueries({ queryKey: ['properties'], predicate: (q) => q.queryKey[1] !== 'one' });
      toast.success(editing ? 'Listing updated.' : 'Your property is live!');
      navigate(`/properties/${data.property.slug}`);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        toast.error(errorMessage(err), { duration: 10_000, action: { label: 'Reload', onClick: () => window.location.reload() } });
        return;
      }
      setErrors(fieldErrors(err));
      setScrollToError((n) => n + 1);
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const section = 'card space-y-5 p-6';
  return (
    <div className="container-page max-w-4xl py-10">
      <Seo title={editing ? 'Edit listing' : 'List your property'} noindex />
      <Link to="/dashboard" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-emerald-700">
        <ChevronLeft className="size-4" /> Dashboard
      </Link>
      <h1 className="text-3xl font-bold">{editing ? 'Edit your listing' : 'List your property'}</h1>
      <p className="mt-1 text-slate-500">{editing ? 'Changes go live as soon as you save.' : 'It takes about two minutes. Listings are free.'}</p>

      <form onSubmit={submit} noValidate className="mt-8 space-y-6">
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={section}>
          <h2 className="text-lg font-semibold">Basics</h2>
          <Input label="Title" placeholder="e.g. Sunny 3 BHK with balcony in Baner" maxLength={120} value={form.title} onChange={set('title')} error={errors.title} required />
          <div>
            <span className="label">Property type</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Object.entries(TYPE_LABELS).map(([v, l]) => (
                <button type="button" key={v} onClick={() => setForm((f) => ({ ...f, type: v }))} aria-pressed={form.type === v} className={clsx('rounded-xl border px-3 py-2.5 text-sm font-medium transition', form.type === v ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-600/20' : 'border-slate-200 hover:border-emerald-300')}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <Textarea label="Description" rows={6} maxLength={5000} placeholder="What makes this home special? Mention floor, facing, nearby schools, metro, parking…" value={form.description} onChange={set('description')} error={errors.description} hint={`${form.description.length}/5000`} />
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className={section}>
          <h2 className="text-lg font-semibold">Price &amp; size</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Asking price (₹)" type="number" inputMode="numeric" min={10000} step={1000} value={form.price} onChange={set('price')} error={errors.price} hint={Number(form.price) >= 10000 ? `${formatPriceShort(Number(form.price))}` : 'Whole rupees, e.g. 8500000'} required />
            <Input label={isPlot ? 'Plot area (sq ft)' : 'Built-up area (sq ft)'} type="number" inputMode="numeric" min={50} value={form.areaSqft} onChange={set('areaSqft')} error={errors.areaSqft} hint={Number(form.price) && Number(form.areaSqft) ? `≈ ₹${Math.round(Number(form.price) / Number(form.areaSqft)).toLocaleString('en-IN')} per sq ft` : undefined} required />
          </div>
          {!isPlot && (
            <div className="grid gap-4 sm:grid-cols-3">
              <Select label="Bedrooms" value={form.bedrooms} onChange={set('bedrooms')}>
                {Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i === 0 ? 'Studio / none' : `${i} BHK`}</option>)}
              </Select>
              <Select label="Bathrooms" value={form.bathrooms} onChange={set('bathrooms')}>
                {Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i}</option>)}
              </Select>
              <Select label="Furnishing" value={form.furnishing} onChange={set('furnishing')}>
                {Object.entries(FURNISHING_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </div>
          )}
          {editing && (
            <Select label="Status" value={form.status} onChange={set('status')}>
              <option value="available">Available</option>
              <option value="sold">Sold (hide from search)</option>
            </Select>
          )}
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className={section}>
          <h2 className="text-lg font-semibold">Location</h2>
          <Input label="Address (optional)" placeholder="Street / building / landmark" value={form.address} onChange={set('address')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Locality / area" placeholder="e.g. Koramangala" value={form.locality} onChange={set('locality')} error={errors.locality} required />
            <Input label="City" list="pf-cities" placeholder="e.g. Bengaluru" value={form.city} onChange={set('city')} error={errors.city} required />
            <datalist id="pf-cities">{[...new Set([...(meta.data?.cities.map((c) => c.name) ?? []), ...POPULAR_CITIES])].map((c) => <option key={c} value={c} />)}</datalist>
            <Select label="State / UT" value={form.state} onChange={set('state')} error={errors.state}>
              <option value="">Choose…</option>
              {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <Input label="PIN code" inputMode="numeric" maxLength={6} placeholder="560095" value={form.pincode} onChange={set('pincode')} error={errors.pincode} />
          </div>
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className={section}>
          <h2 className="text-lg font-semibold">Amenities</h2>
          <div className="flex flex-wrap gap-2">
            {(meta.data?.amenities ?? []).map((a) => {
              const on = form.amenities.includes(a);
              return (
                <button type="button" key={a} onClick={() => toggleAmenity(a)} aria-pressed={on} className={clsx('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition', on ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-200 text-slate-700 hover:border-emerald-300')}>
                  {on && <Check className="size-3.5" />} {amenityLabel(a)}
                </button>
              );
            })}
          </div>
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className={section}>
          <ImageUploader
            existing={existing.data?.images ?? []}
            removed={removed}
            onToggleRemove={(rid) => setRemoved((r) => (r.includes(rid) ? r.filter((x) => x !== rid) : [...r, rid]))}
            files={files}
            onFilesChange={(f) => (setFiles(f), setErrors((e) => ({ ...e, images: '' })))}
            error={errors.images}
            maxImages={maxImages}
          />
        </motion.section>

        <div className="sticky bottom-4 z-10">
          <div className="card flex items-center justify-between gap-4 p-4 shadow-lift">
            <div className="min-w-0 flex-1">
              {busy && files.length > 0 ? (
                <div>
                  <p className="text-sm text-slate-600">Uploading photos… {progress}%</p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <motion.div className="h-full bg-emerald-600" animate={{ width: `${progress}%` }} />
                  </div>
                </div>
              ) : (
                <p className="truncate text-sm text-slate-500">{imageCount} photo{imageCount === 1 ? '' : 's'} · {form.amenities.length} amenities</p>
              )}
            </div>
            <Link to="/dashboard" className="btn-ghost">Cancel</Link>
            <button className="btn-primary px-6" disabled={busy}>
              {busy && <Spinner />} {editing ? 'Save changes' : 'Publish listing'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
