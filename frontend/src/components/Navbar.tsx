import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { LayoutDashboard, LogOut, Menu, Plus, Sparkles, X } from 'lucide-react';
import clsx from 'clsx';
import { Logo } from './Logo';
import { useAuth } from '../context/AuthContext';
import { AI_HUB_ENABLED } from '../lib/api';

const links = [
  { to: '/properties', label: 'Buy' },
  { to: '/properties?type=villa', label: 'Villas' },
  { to: '/properties?type=plot', label: 'Plots' },
  ...(AI_HUB_ENABLED ? [{ to: '/ai-hub', label: 'AI Hub' }] : []),
];

export function Navbar() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => setOpen(false), [location.pathname, location.search]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const onLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <header className={clsx('sticky top-0 z-40 transition-all duration-300', scrolled ? 'border-b border-slate-200/70 bg-white/85 shadow-sm backdrop-blur-lg' : 'bg-white/60 backdrop-blur')}>
      <nav className="container-page flex h-16 items-center justify-between gap-4" aria-label="Main">
        <Logo />
        <div className="hidden items-center gap-1 md:flex">
          {links.map((l) => {
            // Exact match on path + query: "Buy", "Villas" and "Plots" all live on /properties.
            const active = l.to === location.pathname + location.search;
            return (
            <Link
              key={l.label}
              to={l.to}
              aria-current={active ? 'page' : undefined}
              className={clsx('rounded-lg px-3 py-2 text-sm font-medium transition hover:bg-slate-100 hover:text-slate-900', active ? 'text-emerald-700' : 'text-slate-600')}
            >
              {l.label === 'AI Hub' ? (
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="size-3.5 text-amber-500" /> AI Hub
                </span>
              ) : (
                l.label
              )}
            </Link>
            );
          })}
        </div>
        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <>
              <Link to="/properties/new" className="btn-secondary">
                <Plus className="size-4" /> List property
              </Link>
              <Link to="/dashboard" className="btn-ghost">
                <LayoutDashboard className="size-4" /> Dashboard
              </Link>
              <div className="ml-1 flex items-center gap-2 border-l border-slate-200 pl-3">
                <span className="grid size-8 place-items-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800" title={user.email}>
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <button onClick={onLogout} className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800" aria-label="Log out" title="Log out">
                  <LogOut className="size-4" />
                </button>
              </div>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost">
                Log in
              </Link>
              <Link to="/register" className="btn-primary">
                Sign up free
              </Link>
            </>
          )}
        </div>
        <button className="rounded-lg p-2 text-slate-700 md:hidden" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </nav>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-slate-200 bg-white md:hidden">
            <div className="container-page flex flex-col gap-1 py-3">
              {links.map((l) => (
                <Link key={l.label} to={l.to} className="rounded-lg px-3 py-2.5 font-medium text-slate-700 hover:bg-slate-50">
                  {l.label}
                </Link>
              ))}
              <div className="my-2 h-px bg-slate-100" />
              {user ? (
                <>
                  <Link to="/properties/new" className="rounded-lg px-3 py-2.5 font-medium text-slate-700 hover:bg-slate-50">List a property</Link>
                  <Link to="/dashboard" className="rounded-lg px-3 py-2.5 font-medium text-slate-700 hover:bg-slate-50">Dashboard</Link>
                  <button onClick={onLogout} className="rounded-lg px-3 py-2.5 text-left font-medium text-rose-600 hover:bg-rose-50">Log out</button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/login" className="btn-secondary">Log in</Link>
                  <Link to="/register" className="btn-primary">Sign up</Link>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
