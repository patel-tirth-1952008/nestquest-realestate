import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { LoaderCircle, SearchX } from 'lucide-react';
import clsx from 'clsx';
import type { AppointmentStatus } from '../lib/types';
import { STATUS_LABELS } from '../lib/format';

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={clsx('animate-spin', className ?? 'size-4')} aria-hidden />;
}

export function PageLoader() {
  return (
    <div className="grid min-h-[50vh] place-items-center" role="status" aria-label="Loading">
      <Spinner className="size-8 text-emerald-700" />
    </div>
  );
}

type FieldWrap = { label: string; error?: string; hint?: string; className?: string };

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldWrap>(function Input({ label, error, hint, className, id, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={className}>
      <label htmlFor={fid} className="label">
        {label}
      </label>
      <input ref={ref} id={fid} className="input" aria-invalid={Boolean(error)} aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined} {...rest} />
      {error ? (
        <p id={`${fid}-err`} className="mt-1.5 text-xs font-medium text-rose-600">{error}</p>
      ) : hint ? (
        <p id={`${fid}-hint`} className="mt-1.5 text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
});

export function Select({ label, error, className, id, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & FieldWrap & { children: ReactNode }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={className}>
      <label htmlFor={fid} className="label">{label}</label>
      <select id={fid} className="input pr-8" aria-invalid={Boolean(error)} aria-describedby={error ? `${fid}-err` : undefined} {...rest}>
        {children}
      </select>
      {error && <p id={`${fid}-err`} className="mt-1.5 text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
}

export function Textarea({ label, error, hint, className, id, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldWrap) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={className}>
      <label htmlFor={fid} className="label">{label}</label>
      <textarea id={fid} className="input min-h-28 resize-y" aria-invalid={Boolean(error)} aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined} {...rest} />
      {error ? <p id={`${fid}-err`} className="mt-1.5 text-xs font-medium text-rose-600">{error}</p> : hint ? <p id={`${fid}-hint`} className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function EmptyState({ title, children, icon, action }: { title: string; children?: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">{icon ?? <SearchX className="size-7" />}</div>
      <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
      {children && <div className="mt-1.5 max-w-md text-sm text-slate-500">{children}</div>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

const statusStyles: Record<AppointmentStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  confirmed: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-500/20',
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <span className={clsx('chip ring-1 ring-inset', statusStyles[status])}>
      <span className={clsx('size-1.5 rounded-full', status === 'pending' ? 'bg-amber-500' : status === 'confirmed' ? 'bg-emerald-500' : 'bg-slate-400')} />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card border-rose-200 bg-rose-50/50 px-6 py-10 text-center" role="alert">
      <p className="font-medium text-rose-800">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn-secondary mt-4">
          Try again
        </button>
      )}
    </div>
  );
}
