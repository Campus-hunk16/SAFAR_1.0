import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ShieldCheck, UserRound } from 'lucide-react';
import Logo from '../../components/Logo';
import Input, { PasswordInput } from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import FullPageLoader from '../../components/ui/FullPageLoader';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { getErrorMessage } from '../../services/api';

/** Separate sign-in page for administrators (username + password). Travellers use /login. */
export default function AdminLoginPage() {
  const { status, user, adminLogin, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authenticated' && user?.role === 'admin') return <Navigate to="/admin" replace />;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!username.trim()) next.username = 'Username is required';
    if (!password) next.password = 'Password is required';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      // A traveller signed in on this browser is signed out first: this page is for admins only.
      if (status === 'authenticated') await logout();
      const admin = await adminLogin(username.trim(), password);
      toast.success(`Welcome, ${admin.fullName}`);
      navigate('/admin', { replace: true });
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#1e1b4b] px-4 py-10">
      <div aria-hidden className="pointer-events-none fixed -top-32 -right-32 h-96 w-96 rounded-full bg-primary/40 blur-3xl" />
      <div className="animate-fade-up relative w-full max-w-md rounded-2xl bg-white p-8 shadow-lift">
        <div className="flex items-center justify-between">
          <Logo />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Admin
          </span>
        </div>
        <h1 className="mt-8 text-2xl font-bold">Admin login</h1>
        <p className="mt-1 text-sm text-muted">Sign in to manage users, destinations and the SAFAR platform.</p>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          {formError && <Alert variant="error">{formError}</Alert>}
          <Input
            label="Username"
            icon={UserRound}
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={errors.username}
            placeholder="admin username"
            required
          />
          <PasswordInput
            label="Password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            required
          />
          <Button type="submit" size="lg" loading={submitting} className="w-full">
            Log in to admin panel
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-muted">
          Not an administrator?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Traveller login
          </Link>
        </p>
      </div>
    </div>
  );
}
