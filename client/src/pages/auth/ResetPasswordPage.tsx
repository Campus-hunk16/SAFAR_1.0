import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PasswordInput } from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import ButtonLink from '../../components/ui/ButtonLink';
import PasswordChecklist from '../../components/PasswordChecklist';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { getErrorMessage } from '../../services/api';
import { resetPassword } from '../../services/authService';
import { isStrongPassword } from '../../utils/validation';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const toast = useToast();
  const { status, logout } = useAuth();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!token) {
    return (
      <div className="animate-fade-up space-y-4">
        <h1 className="text-2xl font-bold">Reset link missing</h1>
        <Alert variant="error">This page needs the link from your password reset email.</Alert>
        <ButtonLink to="/forgot-password">Request a new link</ButtonLink>
      </div>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!isStrongPassword(password)) next.password = 'Password does not meet the requirements';
    if (confirm !== password) next.confirm = 'Passwords do not match';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      const message = await resetPassword(token, password);
      // The server signed out every session; mirror that locally.
      if (status === 'authenticated') await logout();
      toast.success(message);
      navigate('/login', { replace: true });
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <h1 className="text-2xl font-bold">Choose a new password</h1>
      <p className="mt-1 text-sm text-muted">For your security, this will sign you out on all devices.</p>
      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-4">
        {formError && (
          <Alert variant="error">
            {formError}{' '}
            <Link to="/forgot-password" className="font-medium underline">
              Request a new link
            </Link>
          </Alert>
        )}
        <div className="space-y-2">
          <PasswordInput
            label="New password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            required
          />
          <PasswordChecklist password={password} />
        </div>
        <PasswordInput
          label="Confirm new password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirm}
          required
        />
        <Button type="submit" size="lg" loading={submitting} className="w-full">
          Reset password
        </Button>
      </form>
    </div>
  );
}
