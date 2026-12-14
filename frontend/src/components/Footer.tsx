import { Link } from 'react-router';
import { Logo } from './Logo';
import { POPULAR_CITIES } from '../lib/format';

export function Footer() {
  return (
    <footer className="mt-24 bg-slate-950 text-slate-400">
      <div className="container-page grid gap-10 py-14 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo light />
          <p className="mt-4 max-w-sm text-sm leading-relaxed">
            NestQuest helps you find homes, villas, plots and offices for sale across India, and book a site visit straight with the owner. No brokerage on the platform.
          </p>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold text-white">Popular cities</h3>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {POPULAR_CITIES.slice(0, 8).map((c) => (
              <li key={c}>
                <Link to={`/properties?city=${encodeURIComponent(c)}`} className="transition hover:text-emerald-300">
                  {c}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold text-white">NestQuest</h3>
          <ul className="space-y-2 text-sm">
            <li><Link to="/properties" className="transition hover:text-emerald-300">Browse properties</Link></li>
            <li><Link to="/properties/new" className="transition hover:text-emerald-300">List your property</Link></li>
            <li><Link to="/dashboard" className="transition hover:text-emerald-300">Dashboard</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-6 text-xs sm:flex-row">
          <p>© {new Date().getFullYear()} NestQuest. Built for the SapphireIQ Full Stack capstone.</p>
          <p>Prices in INR · Areas in sq ft</p>
        </div>
      </div>
    </footer>
  );
}
