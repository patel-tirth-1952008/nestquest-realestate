import type { PropertyType, Furnishing, AppointmentStatus } from './types';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

/** ₹1,25,00,000 (Indian digit grouping). */
export const formatINR = (n: number) => inr.format(n);

/** Compact Indian notation: ₹1.25 Cr, ₹85 L, ₹45 K. */
export function formatPriceShort(n: number): string {
  const trim = (x: number) => (Math.round(x * 100) / 100).toString();
  if (n >= 1e7) return `₹${trim(n / 1e7)} Cr`;
  if (n >= 1e5) return `₹${trim(n / 1e5)} L`;
  if (n >= 1e3) return `₹${trim(n / 1e3)} K`;
  return `₹${n}`;
}

export const formatArea = (sqft: number) => `${new Intl.NumberFormat('en-IN').format(sqft)} sq ft`;

export const TYPE_LABELS: Record<PropertyType, string> = {
  apartment: 'Apartment',
  'independent-house': 'Independent House',
  villa: 'Villa',
  plot: 'Plot / Land',
  penthouse: 'Penthouse',
  commercial: 'Commercial',
};

export const FURNISHING_LABELS: Record<Furnishing, string> = {
  unfurnished: 'Unfurnished',
  'semi-furnished': 'Semi-furnished',
  furnished: 'Fully furnished',
};

export const STATUS_LABELS: Record<AppointmentStatus, string> = { pending: 'Pending', confirmed: 'Confirmed', cancelled: 'Cancelled' };

export const amenityLabel = (a: string) => a.split('-').map((w) => (w === 'ac' ? 'AC' : w[0].toUpperCase() + w.slice(1))).join(' ');

export const bhkLabel = (bedrooms: number, type: PropertyType) => (type === 'plot' || type === 'commercial' || !bedrooms ? TYPE_LABELS[type] : `${bedrooms} BHK ${TYPE_LABELS[type]}`);

/** "Sat, 14 Dec 2026 · 11:30 AM" in India time. */
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true });
  return `${date} · ${time.toUpperCase()}`;
}

export const timeAgo = (iso: string) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  const steps: [number, string][] = [[60, 'second'], [60, 'minute'], [24, 'hour'], [30, 'day'], [12, 'month'], [Infinity, 'year']];
  let v = s;
  for (const [n, unit] of steps) {
    if (v < n) return `${v} ${unit}${v === 1 ? '' : 's'} ago`;
    v = Math.floor(v / n);
  }
  return '';
};

export const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir',
  'Ladakh', 'Lakshadweep', 'Puducherry',
];

export const POPULAR_CITIES = ['Mumbai', 'Bengaluru', 'Pune', 'Hyderabad', 'Gurugram', 'Noida', 'Chennai', 'Ahmedabad', 'Kolkata', 'Goa', 'Jaipur', 'Kochi', 'Delhi'];

/** Viewing slots: 9:00 AM - 7:00 PM IST every 30 minutes. */
export const TIME_SLOTS = Array.from({ length: 21 }, (_, i) => {
  const mins = 9 * 60 + i * 30;
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
});

export function slotLabel(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "2026-12-15" + "11:30" (India time) -> ISO instant. */
export function istToIso(date: string, hhmm: string) {
  return new Date(`${date}T${hhmm}:00+05:30`).toISOString();
}

/** Today's date in India as YYYY-MM-DD (for <input type="date" min>). */
export function todayIst(offsetDays = 0) {
  const d = new Date(Date.now() + 330 * 60_000 + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
}
