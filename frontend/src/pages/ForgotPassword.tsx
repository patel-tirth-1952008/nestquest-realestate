import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { MailCheck } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import { Seo } from '../components/Seo';
import { Input, Spinner } from '../components/ui';
import { api, errorMessage } from '../lib/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post<{ message: string }>('/auth/forgot-password', { email: email.trim() });
      setSent(data.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Forgot your password?" subtitle="Enter your email and we'll send you a secure link to choose a new one.">
      <Seo title="Reset password" noindex path="/forgot-password" />
      {sent ? (
        <div className="card p-6 text-center">
          <MailCheck className="mx-auto size-10 text-emerald-600" />
          <p className="mt-3 text-slate-700">{sent}</p>
          <p className="mt-2 text-sm text-slate-500">The link expires in 30 minutes.</p>
          <Link to="/login" className="btn-secondary mt-6">Back to log in</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700" role="alert">{error}</p>}
          <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn-primary w-full py-3" disabled={busy || !email}>
            {busy && <Spinner />} Send reset link
          </button>
          <p className="text-center text-sm"><Link to="/login" className="font-medium text-emerald-700 hover:underline">Back to log in</Link></p>
        </form>
      )}
    </AuthShell>
  );
}
