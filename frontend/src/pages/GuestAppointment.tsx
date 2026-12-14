import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { CalendarDays, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { Seo } from '../components/Seo';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PropertyImg } from '../components/PropertyCard';
import { EmptyState, PageLoader, StatusBadge } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { formatWhen } from '../lib/format';
import type { Appointment } from '../lib/types';

/** Guests manage their booking with the secret link from their confirmation email. */
export default function GuestAppointment() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [appt, setAppt] = useState<Appointment | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id || !token) {
      setError('This link is incomplete. Use the link from your confirmation email.');
      setLoading(false);
      return;
    }
    api
      .post<{ appointment: Appointment }>(`/appointments/${id}/guest-lookup`, { token })
      .then((r) => setAppt(r.data.appointment))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [id, token]);

  async function cancel() {
    setBusy(true);
    try {
      const { data } = await api.post<{ appointment: Appointment }>(`/appointments/${id}/guest-cancel`, { token });
      setAppt(data.appointment);
      toast.success('Your visit has been cancelled. The owner has been notified.');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  if (loading) return <PageLoader />;
  return (
    <div className="container-page max-w-xl py-16">
      <Seo title="Your site visit" noindex />
      {error || !appt ? (
        <EmptyState title="We couldn't find that booking" action={<Link to="/properties" className="btn-primary">Browse properties</Link>}>{error}</EmptyState>
      ) : (
        <div className="card overflow-hidden">
          <PropertyImg src={appt.property.image} alt={appt.property.title ?? ''} width={900} className="h-48 w-full object-cover" />
          <div className="p-6">
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-xl font-bold">{appt.property.title}</h1>
              <StatusBadge status={appt.status} />
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500"><MapPin className="size-4" /> {appt.property.locality}, {appt.property.city}</p>
            <p className="mt-4 flex items-center gap-2 font-medium"><CalendarDays className="size-5 text-emerald-700" /> {formatWhen(appt.scheduledAt)}</p>
            <p className="mt-1 text-sm text-slate-500">Booked by {appt.name} ({appt.email})</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {appt.property.slug && !appt.property.removed && <Link to={`/properties/${appt.property.slug}`} className="btn-secondary">View property</Link>}
              {appt.status !== 'cancelled' && new Date(appt.scheduledAt) > new Date() && (
                <button className="btn-danger" onClick={() => setConfirming(true)}>Cancel visit</button>
              )}
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog open={confirming} title="Cancel this site visit?" danger confirmLabel="Yes, cancel" busy={busy} onClose={() => setConfirming(false)} onConfirm={cancel}>
        The owner will be told you can no longer make it. You can always book another slot.
      </ConfirmDialog>
    </div>
  );
}
