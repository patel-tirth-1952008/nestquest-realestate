import { Link } from 'react-router';
import { motion } from 'motion/react';
import { Seo } from '../components/Seo';

export default function NotFound() {
  return (
    <div className="container-page grid min-h-[60vh] place-items-center py-16 text-center">
      <Seo title="Page not found" noindex />
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
        <p className="font-display text-8xl font-extrabold text-emerald-700/20">404</p>
        <h1 className="mt-2 text-3xl font-bold">This address doesn't exist</h1>
        <p className="mt-2 text-slate-500">The page may have moved, or the link is mistyped.</p>
        <div className="mt-8 flex justify-center gap-2">
          <Link to="/" className="btn-secondary">Home</Link>
          <Link to="/properties" className="btn-primary">Browse properties</Link>
        </div>
      </motion.div>
    </div>
  );
}
