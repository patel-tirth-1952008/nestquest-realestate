import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Eye, EyeOff } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import { Seo } from '../components/Seo';
import { Input, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/api';

/** Only same-site relative paths are allowed as redirect targets (no open redirects). */
export const safeNext = (next: string | null) => (next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [form, setForm] = useState({ email: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user) return <Navigate to={next} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const u = await login(form.email.trim(), form.password);
      toast.success(`Welcome back, ${u.name.split(' ')[0]}!`);
      navigate(next, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle={<>New to NestQuest? <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-emerald-700 hover:underline">Create an account</Link></>}>
      <Seo title="Log in" noindex path="/login" />
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700" role="alert">{error}</p>}
        <Input label="Email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <div className="relative">
          <Input label="Password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-9 right-3 text-slate-400 hover:text-slate-600" aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm font-medium text-emerald-700 hover:underline">Forgot password?</Link>
        </div>
        <button className="btn-primary w-full py-3" disabled={busy}>
          {busy && <Spinner />} {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <div className="mt-8 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 p-4 text-sm text-emerald-900">
        <p className="font-semibold">Reviewer demo accounts</p>
        <p className="mt-1">priya@nestquest.demo · arjun@nestquest.demo · rahul@nestquest.demo</p>
        <p>Password: <code className="font-mono">Demo@1234</code></p>
        <button type="button" className="mt-2 font-semibold text-emerald-700 hover:underline" onClick={() => setForm({ email: 'priya@nestquest.demo', password: 'Demo@1234' })}>
          Fill in Priya's login
        </button>
      </div>
    </AuthShell>
  );
}
