import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarCheck, CalendarDays, Eye, Heart, Home, Inbox, Lock, Mail, MessageSquare, Pencil, Phone, Plus, Trash2, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import clsx from 'clsx';
import { Seo } from '../components/Seo';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PropertyCard, PropertyImg } from '../components/PropertyCard';
import { EmptyState, ErrorState, Input, Spinner, StatusBadge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useDeleteProperty, useMyAppointments, useMyProperties, useReceivedAppointments, useSaved, useSetAppointmentStatus } from '../lib/queries';
import { api, errorMessage } from '../lib/api';
import { formatPriceShort, formatWhen, TYPE_LABELS } from '../lib/format';
import type { Appointment, AppointmentStatus, Property, User } from '../lib/types';

const TABS = [
  { key: 'visits', label: 'My visits', icon: CalendarDays },
  { key: 'saved', label: 'Saved', icon: Heart },
  { key: 'listings', label: 'My listings', icon: Home },
  { key: 'requests', label: 'Visit requests', icon: Inbox },
  { key: 'account', label: 'Account', icon: UserRound },
] as const;
type Tab = (typeof TABS)[number]['key'];

export default function Dashboard() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const listings = useMyProperties();
  const received = useReceivedAppointments();
  const mine = useMyAppointments();
  const saved = useSaved(true);
  // No tab in the URL: sellers land on their listings, everyone else (most users are buyers) on visits.
  const tab = (TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : listings.data?.length ? 'listings' : 'visits') as Tab;

  const now = Date.now();
  const pending = received.data?.filter((a) => a.status === 'pending' && new Date(a.scheduledAt).getTime() > now).length ?? 0;
  const upcoming = mine.data?.filter((a) => a.status !== 'cancelled' && new Date(a.scheduledAt).getTime() > now).length ?? 0;
  const stats = [
    { label: 'Upcoming visits', value: upcoming, icon: CalendarCheck, tab: 'visits' as Tab },
    { label: 'Saved homes', value: saved.data?.ids.length, icon: Heart, tab: 'saved' as Tab },
    { label: 'Requests to review', value: pending, icon: Inbox, tab: 'requests' as Tab, highlight: pending > 0 },
  ];

  return (
    <div className="container-page py-10">
      <Seo title="Dashboard" noindex path="/dashboard" />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">Dashboard</p>
          <h1 className="text-3xl font-bold">Namaste, {user?.name.split(' ')[0]} 👋</h1>
        </div>
        <Link to="/properties/new" className="btn-primary">
          <Plus className="size-4" /> List a property
        </Link>
      </div>

      <div className="mt-8 grid grid-cols-3 gap-2 sm:gap-4">
        {stats.map((s, i) => (
          <motion.button
            key={s.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            onClick={() => setParams({ tab: s.tab })}
            className={clsx('card flex flex-col items-start gap-2 p-3 text-left transition hover:-translate-y-0.5 hover:shadow-lift sm:flex-row sm:items-center sm:gap-4 sm:p-5', s.highlight && 'ring-2 ring-amber-300')}
          >
            <span className={clsx('hidden size-12 place-items-center rounded-2xl sm:grid', s.highlight ? 'bg-amber-100 text-amber-700' : 'bg-emerald-50 text-emerald-700')}>
              <s.icon className="size-6" />
            </span>
            <span>
              <span className="block font-display text-2xl font-bold sm:text-3xl">{s.value ?? '–'}</span>
              <span className="text-xs text-slate-500 sm:text-sm">{s.label}</span>
            </span>
          </motion.button>
        ))}
      </div>

      <div className="mt-10 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 [scrollbar-width:none]" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setParams({ tab: t.key })}
            className={clsx('relative flex shrink-0 items-center gap-2 px-4 py-3 text-sm font-semibold transition', tab === t.key ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-800')}
          >
            <t.icon className="size-4" /> {t.label}
            {t.key === 'requests' && pending > 0 && <span className="grid size-5 place-items-center rounded-full bg-amber-500 text-xs text-white">{pending}</span>}
            {tab === t.key && <motion.span layoutId="tab-underline" className="absolute inset-x-0 -bottom-px h-0.5 bg-emerald-700" />}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="mt-6" role="tabpanel">
          {tab === 'saved' && <Saved q={saved} />}
          {tab === 'listings' && <Listings q={listings} />}
          {tab === 'requests' && <Appointments q={received} role="owner" />}
          {tab === 'visits' && <Appointments q={mine} role="requester" />}
          {tab === 'account' && user && (user.isDemo ? <DemoAccountNotice /> : <Account user={user} />)}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

type Q<T> = { data?: T; isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown };

function Listings({ q }: { q: Q<Property[]> }) {
  const del = useDeleteProperty();
  const [target, setTarget] = useState<Property | null>(null);

  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={q.refetch} />;
  if (!q.data?.length)
    return (
      <EmptyState title="You haven't listed anything yet" icon={<Home className="size-7" />} action={<Link to="/properties/new" className="btn-primary"><Plus className="size-4" /> List your first property</Link>}>
        Add a property with up to 4 photos and start receiving visit requests.
      </EmptyState>
    );

  return (
    <>
      <ul className="space-y-3">
        {q.data.map((p) => (
          <li key={p.id} className="card flex flex-col gap-4 p-3 sm:flex-row sm:items-center">
            <PropertyImg src={p.images[0]?.url} alt={p.title} width={300} className="h-32 w-full shrink-0 rounded-xl object-cover sm:h-20 sm:w-28" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/properties/${p.slug}`} className="truncate font-semibold hover:text-emerald-700">{p.title}</Link>
                {p.status === 'sold' && <span className="chip bg-rose-100 text-rose-700">Sold</span>}
              </div>
              <p className="text-sm text-slate-500">
                {TYPE_LABELS[p.type]} · {p.location.locality}, {p.location.city} · <span className="font-semibold text-slate-700">{formatPriceShort(p.price)}</span>
              </p>
              {p.requests && p.requests.total > 0 && (
                <p className="mt-1 text-xs text-slate-500">
                  {p.requests.total} visit request{p.requests.total > 1 ? 's' : ''}
                  {p.requests.pending > 0 && <span className="ml-1 font-semibold text-amber-700">· {p.requests.pending} pending</span>}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <Link to={`/properties/${p.slug}`} className="btn-ghost px-3" title="View"><Eye className="size-4" /><span className="sm:sr-only">View</span></Link>
              {p.isDemo ? (
                <span className="chip self-center bg-slate-100 text-slate-600" title="Demo listings are read-only so every reviewer sees the same data"><Lock className="size-3" /> Demo listing</span>
              ) : (
                <>
                  <Link to={`/properties/${p.id}/edit`} className="btn-secondary px-3" title="Edit"><Pencil className="size-4" /><span className="sm:sr-only">Edit</span></Link>
                  <button onClick={() => setTarget(p)} className="btn-ghost px-3 text-rose-600 hover:bg-rose-50" title="Delete"><Trash2 className="size-4" /><span className="sm:sr-only">Delete</span></button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={Boolean(target)}
        title="Delete this listing?"
        danger
        confirmLabel="Delete listing"
        busy={del.isPending}
        onClose={() => setTarget(null)}
        onConfirm={() =>
          target &&
          del.mutate(target.id, {
            onSuccess: () => (toast.success('Listing deleted.'), setTarget(null)),
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      >
        <strong>{target?.title}</strong> and its photos will be removed permanently. Any open visit requests will be cancelled and the visitors notified in their dashboard.
      </ConfirmDialog>
    </>
  );
}

function Appointments({ q, role }: { q: Q<Appointment[]>; role: 'owner' | 'requester' }) {
  const [filter, setFilter] = useState<AppointmentStatus | 'all'>('all');
  const setStatus = useSetAppointmentStatus();
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const act = (a: Appointment, status: 'confirmed' | 'cancelled') => {
    setBusyId(a.id);
    setStatus.mutate(
      { id: a.id, status },
      {
        onSuccess: () => toast.success(status === 'confirmed' ? 'Visit confirmed. We emailed the visitor.' : 'Visit cancelled.'),
        onError: (e) => toast.error(errorMessage(e)),
        onSettled: () => (setBusyId(null), setCancelTarget(null)),
      },
    );
  };

  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={q.refetch} />;
  const all = q.data ?? [];
  if (!all.length)
    return role === 'owner' ? (
      <EmptyState title="No visit requests yet" icon={<Inbox className="size-7" />}>When buyers book a site visit on one of your listings, it shows up here.</EmptyState>
    ) : (
      <EmptyState title="No visits booked" icon={<CalendarDays className="size-7" />} action={<Link to="/properties" className="btn-primary">Find a home to visit</Link>}>
        Book a free site visit from any property page.
      </EmptyState>
    );

  const now = Date.now();
  const at = (a: Appointment) => new Date(a.scheduledAt).getTime();
  const items = all
    .filter((a) => filter === 'all' || a.status === filter)
    // Upcoming first (soonest at the top), then past ones (most recent first).
    .sort((a, b) => (at(a) >= now) !== (at(b) >= now) ? (at(a) >= now ? -1 : 1) : at(a) >= now ? at(a) - at(b) : at(b) - at(a));
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {(['all', 'pending', 'confirmed', 'cancelled'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={clsx('rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition', filter === f ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-slate-300')}>
            {f} ({f === 'all' ? all.length : all.filter((a) => a.status === f).length})
          </button>
        ))}
      </div>
      <ul className="grid gap-3 lg:grid-cols-2">
        {items.map((a) => {
          const past = new Date(a.scheduledAt).getTime() < now;
          const busy = busyId === a.id;
          return (
            <motion.li layout key={a.id} className={clsx('card p-4', past && 'opacity-75')}>
              <div className="flex gap-3">
                <PropertyImg src={a.property.image} alt={a.property.title ?? 'Property'} width={200} className="size-16 shrink-0 rounded-xl object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    {a.property.removed ? (
                      <p className="truncate font-semibold text-slate-500">{a.property.title} <span className="text-xs">(removed)</span></p>
                    ) : (
                      <Link to={`/properties/${a.property.slug}`} className="truncate font-semibold hover:text-emerald-700">{a.property.title}</Link>
                    )}
                    <StatusBadge status={a.status} />
                  </div>
                  <p className="text-sm text-slate-500">{a.property.locality}, {a.property.city}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-800">
                    <CalendarDays className="size-4 text-emerald-700" /> {formatWhen(a.scheduledAt)} {past && <span className="text-xs font-normal text-slate-500">(past)</span>}
                  </p>
                </div>
              </div>
              {role === 'owner' && (
                <div className="mt-3 space-y-1 rounded-xl bg-slate-50 p-3 text-sm">
                  <p className="font-semibold">{a.name} {a.isGuest && <span className="chip ml-1 bg-white text-slate-500 ring-1 ring-slate-200">Guest</span>}</p>
                  {a.contactHidden ? (
                    <>
                      <p className="flex items-center gap-1.5 text-slate-600"><Mail className="size-3.5" /> {a.email}</p>
                      {a.phone && <p className="flex items-center gap-1.5 text-slate-600"><Phone className="size-3.5" /> {a.phone}</p>}
                      <p className="flex items-center gap-1.5 text-xs text-slate-500"><Lock className="size-3" /> Contact details are hidden on shared demo accounts.</p>
                    </>
                  ) : (
                    <>
                      <p className="flex items-center gap-1.5 text-slate-600"><Mail className="size-3.5" /> <a href={`mailto:${a.email}`} className="hover:underline">{a.email}</a></p>
                      {a.phone && <p className="flex items-center gap-1.5 text-slate-600"><Phone className="size-3.5" /> <a href={`tel:${a.phone}`} className="hover:underline">{a.phone}</a></p>}
                    </>
                  )}
                </div>
              )}
              {a.message && (
                <p className="mt-2 flex gap-1.5 text-sm text-slate-600"><MessageSquare className="mt-0.5 size-3.5 shrink-0" /> <span className="italic">“{a.message}”</span></p>
              )}
              {a.status === 'cancelled' && a.cancelReason && <p className="mt-2 text-xs text-slate-500">Reason: {a.cancelReason}</p>}
              {!past && a.status !== 'cancelled' && (
                <div className="mt-3 flex justify-end gap-2">
                  {role === 'owner' && a.status === 'pending' && (
                    <button className="btn-primary px-3 py-2" disabled={busy} onClick={() => act(a, 'confirmed')}>
                      {busy ? <Spinner /> : <CalendarCheck className="size-4" />} Confirm
                    </button>
                  )}
                  <button className="btn-secondary px-3 py-2 text-rose-600" disabled={busy} onClick={() => setCancelTarget(a)}>
                    {role === 'owner' && a.status === 'pending' ? 'Decline' : 'Cancel visit'}
                  </button>
                </div>
              )}
            </motion.li>
          );
        })}
      </ul>
      <ConfirmDialog open={Boolean(cancelTarget)} title={role === 'owner' ? 'Cancel this visit?' : 'Cancel your visit?'} danger confirmLabel="Yes, cancel" busy={setStatus.isPending} onClose={() => setCancelTarget(null)} onConfirm={() => cancelTarget && act(cancelTarget, 'cancelled')}>
        {role === 'owner' ? 'The visitor will get an email letting them know.' : 'The owner will be notified that you can no longer make it.'}
      </ConfirmDialog>
    </>
  );
}

function Account({ user }: { user: User }) {
  const { updateUser, setSession } = useAuth();
  const [profile, setProfile] = useState({ name: user.name, phone: user.phone });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [busy, setBusy] = useState<'profile' | 'pw' | null>(null);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setBusy('profile');
    try {
      const { data } = await api.patch<{ user: User }>('/users/me', profile);
      updateUser(data.user);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setBusy('pw');
    try {
      const { data } = await api.post<{ token: string; message: string }>('/users/me/password', pw);
      setSession(data.token, user);
      setPw({ currentPassword: '', newPassword: '' });
      toast.success('Password changed. Other devices have been signed out.');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={saveProfile} className="card space-y-4 p-6">
        <h2 className="text-lg font-semibold">Profile</h2>
        <Input label="Email" value={user.email} disabled hint="Your email can't be changed." />
        <Input label="Full name" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} required />
        <Input label="Mobile" type="tel" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
        <button className="btn-primary" disabled={busy === 'profile'}>{busy === 'profile' && <Spinner />} Save changes</button>
      </form>
      <form onSubmit={changePassword} className="card space-y-4 p-6">
        <h2 className="text-lg font-semibold">Change password</h2>
        <Input label="Current password" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
        <Input label="New password" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} hint="At least 8 characters with a letter and a number." required />
        <button className="btn-primary" disabled={busy === 'pw' || !pw.currentPassword || !pw.newPassword}>{busy === 'pw' && <Spinner />} Update password</button>
      </form>
    </div>
  );
}

function Saved({ q }: { q: Q<{ ids: string[]; items: Property[] }> }) {
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={q.refetch} />;
  if (!q.data?.items.length)
    return (
      <EmptyState title="No saved homes yet" icon={<Heart className="size-7" />} action={<Link to="/properties" className="btn-primary">Browse properties</Link>}>
        Tap the heart on any property to shortlist it here and compare later.
      </EmptyState>
    );
  return (
    <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
      {q.data.items.map((p, i) => <PropertyCard key={p.id} property={p} index={i} />)}
    </div>
  );
}

function DemoAccountNotice() {
  return (
    <EmptyState title="This is a shared demo account" icon={<Lock className="size-7" />} action={<Link to="/register" className="btn-primary">Create your own account</Link>}>
      Every reviewer uses the same demo logins, so their name, phone and password can't be changed. Register your own free account to try account settings.
    </EmptyState>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="card flex items-center gap-4 p-3">
          <div className="skeleton h-20 w-28" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-4 w-1/2" />
            <div className="skeleton h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
