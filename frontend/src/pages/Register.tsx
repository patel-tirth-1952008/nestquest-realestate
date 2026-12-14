import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { AuthShell, PasswordStrength } from '../components/AuthShell';
import { Seo } from '../components/Seo';
import { Input, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage, fieldErrors } from '../lib/api';
import { safeNext } from './Login';

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={next} replace />;
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => (setForm({ ...form, [k]: e.target.value }), setErrors({ ...errors, [k]: '' }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const local: Record<string, string> = {};
    if (form.name.trim().length < 2) local.name = 'Enter your full name.';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) local.email = 'Enter a valid email address.';
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) local.password = 'Use at least 8 characters with a letter and a number.';
    if (Object.keys(local).length) return setErrors(local);
    setBusy(true);
    try {
      const u = await register({ ...form, name: form.name.trim(), email: form.email.trim() });
      toast.success(`Welcome to NestQuest, ${u.name.split(' ')[0]}!`);
      navigate(next, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Create your account" subtitle={<>Already registered? <Link to="/login" className="font-semibold text-emerald-700 hover:underline">Log in</Link></>}>
      <Seo title="Create an account" noindex path="/register" />
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Full name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} required />
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} required />
        <Input label="Mobile (optional)" type="tel" autoComplete="tel" placeholder="98765 43210" value={form.phone} onChange={set('phone')} error={errors.phone} hint="Shared only with owners you request a visit from." />
        <div>
          <Input label="Password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} required />
          <PasswordStrength value={form.password} />
        </div>
        <button className="btn-primary w-full py-3" disabled={busy}>
          {busy && <Spinner />} {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  );
}
