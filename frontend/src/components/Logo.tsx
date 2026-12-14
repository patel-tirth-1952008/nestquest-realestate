import { Link } from 'react-router';

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="group flex items-center gap-2" aria-label="NestQuest home">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-800 shadow-sm shadow-emerald-900/30 transition group-hover:rotate-[-6deg]">
        <svg viewBox="0 0 32 32" className="size-5" aria-hidden>
          <path d="M5 16.5 16 7l11 9.5V26a1.5 1.5 0 0 1-1.5 1.5H20V20h-8v7.5H6.5A1.5 1.5 0 0 1 5 26z" fill="#ecfdf5" />
          <circle cx="24.5" cy="7.5" r="3" fill="#fbbf24" />
        </svg>
      </span>
      <span className={`font-display text-xl font-bold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>
        Nest<span className={light ? 'text-emerald-300' : 'text-emerald-700'}>Quest</span>
      </span>
    </Link>
  );
}
