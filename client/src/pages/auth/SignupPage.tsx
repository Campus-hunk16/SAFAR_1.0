import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, User } from 'lucide-react';
import Input, { PasswordInput } from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import PasswordChecklist from '../../components/PasswordChecklist';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { isStrongPassword, isValidEmail } from '../../utils/validation';
import { firstName } from '../../utils/format';

type Errors = Partial<Record<'fullName' | 'email' | 'password' | 'confirm', string>>;

export default function SignupPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  function validate(): Errors {
    const next: Errors = {};
    if (form.fullName.trim().length < 2) next.fullName = 'Please enter your name';
    if (!isValidEmail(form.email)) next.email = 'Enter a valid email address';
    if (!isStrongPassword(form.password)) next.password = 'Password does not meet the requirements';
    if (form.confirm !== form.password) next.confirm = 'Passwords do not match';
    return next;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const next = validate();
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      const user = await register(form.fullName.trim(), form.email, form.password);
      toast.success(`Welcome to SAFAR, ${firstName(user.fullName)}!`);
      navigate('/onboarding', { replace: true });
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length) setErrors(fieldErrors);
      else setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <h1 className="text-2xl font-bold">Create your account</h1>
      <p className="mt-1 text-sm text-muted">Start planning solo trips that feel made for you.</p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-4">
        {formError && <Alert variant="error">{formError}</Alert>}
        <Input
          label="Full name"
          icon={User}
          autoComplete="name"
          value={form.fullName}
          onChange={set('fullName')}
          error={errors.fullName}
          placeholder="Your name"
          required
        />
        <Input
          label="Email"
          type="email"
          icon={Mail}
          autoComplete="email"
          value={form.email}
          onChange={set('email')}
          error={errors.email}
          placeholder="you@example.com"
          required
        />
        <div className="space-y-2">
          <PasswordInput
            label="Password"
            autoComplete="new-password"
            value={form.password}
            onChange={set('password')}
            error={errors.password}
            required
          />
          <PasswordChecklist password={form.password} />
        </div>
        <PasswordInput
          label="Confirm password"
          autoComplete="new-password"
          value={form.confirm}
          onChange={set('confirm')}
          error={errors.confirm}
          required
        />
        <Button type="submit" size="lg" loading={submitting} className="w-full">
          Create account
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-primary hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
