import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, CircleCheck, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { api, errorMessage, fieldErrors, newIdempotencyKey } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Appointment, Property } from '../lib/types';
import { availableSlots, firstBookableDate, formatWhen, istToIso, slotLabel, todayIst } from '../lib/format';
import { Input, Spinner, Textarea } from './ui';

/** Book a site visit, as a guest or as the logged-in user (two API routes, one form). */
export function BookingForm({ property }: { property: Property }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [form, setForm] = useState(() => {
    const date = todayIst(1);
    return { name: '', email: '', phone: user?.phone ?? '', date, time: '11:00', message: '' };
  });
  // Only slots the server will accept: at least 1 hour ahead (so on today's date, earlier slots go).
  const minDate = firstBookableDate();
  const slots = useMemo(() => availableSlots(form.date), [form.date]);
  useEffect(() => {
    if (slots.length && !slots.includes(form.time)) setForm((f) => ({ ...f, time: slots[0] }));
  }, [slots, form.time]);
  // The profile may arrive after the form first renders: fill the phone then, unless already typed.
  useEffect(() => {
    if (user?.phone) setForm((f) => (f.phone ? f : { ...f, phone: user.phone }));
  }, [user?.phone]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ appointment: Appointment; cancelToken?: string } | null>(null);
  // One key per booking attempt: a double click or a retried request can't create two bookings.
  const idemKey = useRef(newIdempotencyKey());

  if (user && property.ownerId === user.id) {
    return (
      <div className="card p-6">
        <h2 className="text-lg font-semibold">This is your listing</h2>
        <p className="mt-1 text-sm text-slate-500">Viewing requests from buyers appear in your dashboard.</p>
        <div className="mt-4 flex gap-2">
          <Link to={`/properties/${property.id}/edit`} className="btn-secondary flex-1">Edit listing</Link>
          <Link to="/dashboard?tab=requests" className="btn-primary flex-1">View requests</Link>
        </div>
      </div>
    );
  }

  if (property.status !== 'available') {
    return (
      <div className="card p-6 text-center">
        <h2 className="text-lg font-semibold">This property has been sold</h2>
        <Link to="/properties" className="btn-primary mt-4 w-full">Browse similar homes</Link>
      </div>
    );
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: '' }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const local: Record<string, string> = {};
    if (!user && form.name.trim().length < 2) local.name = 'Enter your name.';
    if (!user && !/^\S+@\S+\.\S+$/.test(form.email)) local.email = 'Enter a valid email.';
    if (form.phone && !/^(\+91[\s-]?)?[6-9]\d{9}$/.test(form.phone.replace(/[\s-]/g, ''))) local.phone = 'Enter a valid 10-digit mobile number.';
    if (!form.date) local.date = 'Pick a date.';
    else if (!slots.length) local.date = 'No more slots today. Please pick another date.';
    if (Object.keys(local).length) return setErrors(local);

    setBusy(true);
    try {
      const body = { propertyId: property.id, scheduledAt: istToIso(form.date, form.time), phone: form.phone, message: form.message, ...(user ? {} : { name: form.name, email: form.email }) };
      const { data } = await api.post<{ appointment: Appointment; cancelToken?: string }>(user ? '/appointments' : '/appointments/guest', body, {
        headers: { 'Idempotency-Key': idemKey.current },
      });
      setDone(data);
      idemKey.current = newIdempotencyKey();
      if (user) qc.invalidateQueries({ queryKey: ['appointments'] });
      toast.success('Viewing requested! The owner has been notified.');
    } catch (err) {
      const fe = fieldErrors(err);
      if (fe.scheduledAt) fe.date = fe.scheduledAt;
      setErrors(fe);
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="bg-gradient-to-br from-emerald-700 to-emerald-900 px-6 py-5 text-white">
        <h2 className="text-lg font-semibold">Book a free site visit</h2>
        <p className="mt-0.5 text-sm text-emerald-100">Pick a slot, the owner confirms by email.</p>
      </div>
      <AnimatePresence mode="wait">
        {done ? (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="p-6 text-center">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.1 }} className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-emerald-100 text-emerald-700">
              <CircleCheck className="size-8" />
            </motion.div>
            <h3 className="font-semibold">Request sent</h3>
            <p className="mt-1 text-sm text-slate-600">{formatWhen(done.appointment.scheduledAt)}</p>
            <p className="mt-3 text-sm text-slate-500">
              {user ? 'Track it in your dashboard.' : `We've emailed ${done.appointment.email} a confirmation with a link to cancel if your plans change.`}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              {user ? (
                <Link to="/dashboard?tab=visits" className="btn-primary">Go to dashboard</Link>
              ) : (
                <>
                  {done.cancelToken && (
                    <Link to={`/appointments/${done.appointment.id}/cancel?token=${done.cancelToken}`} className="btn-secondary">Manage this booking</Link>
                  )}
                  <Link to={`/register`} className="btn-primary">Create an account to track visits</Link>
                </>
              )}
              <button className="text-sm font-medium text-emerald-700 hover:underline" onClick={() => setDone(null)}>Book another slot</button>
            </div>
          </motion.div>
        ) : (
          <motion.form key="form" onSubmit={submit} noValidate className="space-y-4 p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {user ? (
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
                Booking as <strong className="text-slate-900">{user.name}</strong> ({user.email})
              </p>
            ) : (
              <>
                <Input label="Your name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} required />
                <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} required />
              </>
            )}
            <Input label="Mobile (optional)" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" value={form.phone} onChange={set('phone')} error={errors.phone} />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="bk-date"><CalendarDays className="mr-1 inline size-3.5" />Date</label>
                <input id="bk-date" type="date" className="input" min={minDate} max={todayIst(59)} value={form.date} onChange={set('date')} aria-invalid={Boolean(errors.date)} aria-describedby={errors.date ? 'bk-date-err' : undefined} required />
              </div>
              <div>
                <label className="label" htmlFor="bk-time"><Clock className="mr-1 inline size-3.5" />Time (IST)</label>
                <select id="bk-time" className="input" value={form.time} onChange={set('time')} disabled={!slots.length}>
                  {slots.length ? slots.map((t) => <option key={t} value={t}>{slotLabel(t)}</option>) : <option>No slots left</option>}
                </select>
              </div>
            </div>
            {errors.date && <p id="bk-date-err" className="-mt-2 text-xs font-medium text-rose-600">{errors.date}</p>}
            <Textarea label="Message (optional)" rows={3} maxLength={1000} placeholder="Anything the owner should know?" value={form.message} onChange={set('message')} />
            <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
              {busy ? <Spinner /> : <CalendarDays className="size-4" />} {busy ? 'Sending request…' : 'Request a visit'}
            </button>
            {!user && (
              <p className="text-center text-xs text-slate-500">
                Have an account? <Link to={`/login?next=/properties/${property.slug}`} className="font-medium text-emerald-700 hover:underline">Log in</Link> to track your visits.
              </p>
            )}
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
