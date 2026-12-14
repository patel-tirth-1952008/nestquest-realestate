import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { AuthShell, PasswordStrength } from '../components/AuthShell';
import { Seo } from '../components/Seo';
import { Input, Spinner } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { User } from '../lib/types';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post<{ token: string; user: User; message: string }>('/auth/reset-password', { token, password });
      setSession(data.token, data.user);
      toast.success(data.message);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!token)
    return (
      <AuthShell title="Invalid reset link" subtitle="This link is missing its token. Please request a new one.">
        <Link to="/forgot-password" className="btn-primary">Request a new link</Link>
      </AuthShell>
    );

  return (
    <AuthShell title="Choose a new password" subtitle="You'll be logged in right away, and signed out on every other device.">
      <Seo title="Choose a new password" noindex />
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && (
          <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700" role="alert">
            {error} {/expired|invalid/i.test(error) && <Link to="/forgot-password" className="underline">Request a new link</Link>}
          </p>
        )}
        <div>
          <Input label="New password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <PasswordStrength value={password} />
        </div>
        <Input label="Confirm new password" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        <button className="btn-primary w-full py-3" disabled={busy || !password}>
          {busy && <Spinner />} Update password
        </button>
      </form>
    </AuthShell>
  );
}
