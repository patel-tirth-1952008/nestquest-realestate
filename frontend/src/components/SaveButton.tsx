import { useLocation, useNavigate } from 'react-router';
import { Heart } from 'lucide-react';
import { toast } from 'sonner';
import clsx from 'clsx';
import { useAuth } from '../context/AuthContext';
import { useSaved, useToggleSaved } from '../lib/queries';
import { errorMessage } from '../lib/api';
import type { Property } from '../lib/types';

/** Heart toggle to shortlist a home. Logged-out visitors are sent to log in (and brought back). */
export function SaveButton({ property, variant = 'overlay' }: { property: Property; variant?: 'overlay' | 'button' }) {
  const { user } = useAuth();
  const saved = useSaved(Boolean(user));
  const toggle = useToggleSaved();
  const navigate = useNavigate();
  const location = useLocation();
  const isSaved = Boolean(saved.data?.ids.includes(property.id));

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault(); // the overlay sits inside a card link
    e.stopPropagation();
    if (!user) {
      toast('Log in to save homes to your shortlist.', { action: { label: 'Log in', onClick: () => navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`) } });
      return;
    }
    toggle.mutate(
      { property, save: !isSaved },
      {
        onSuccess: () => toast.success(isSaved ? 'Removed from your saved homes.' : 'Saved! Find it under Dashboard → Saved.'),
        onError: (err) => toast.error(errorMessage(err)),
      },
    );
  };

  const label = isSaved ? `Remove ${property.title} from saved homes` : `Save ${property.title}`;
  if (variant === 'button')
    return (
      <button type="button" onClick={onClick} aria-pressed={isSaved} aria-label={label} className="btn-secondary">
        <Heart className={clsx('size-4 transition', isSaved && 'fill-rose-500 text-rose-500')} /> {isSaved ? 'Saved' : 'Save'}
      </button>
    );
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isSaved}
      aria-label={label}
      title={isSaved ? 'Saved' : 'Save'}
      className="grid size-9 place-items-center rounded-full bg-white/90 text-slate-700 shadow backdrop-blur transition hover:scale-110 hover:bg-white focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none active:scale-95"
    >
      <Heart className={clsx('size-[18px] transition', isSaved && 'fill-rose-500 text-rose-500')} />
    </button>
  );
}
