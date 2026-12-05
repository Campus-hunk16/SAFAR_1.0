import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, MailCheck } from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import { getErrorMessage } from '../../services/api';
import { requestPasswordReset } from '../../services/authService';
import { isValidEmail } from '../../utils/validation';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!isValidEmail(email)) {
      setError('Enter a valid email address');
      return;
    }
    setError(undefined);
    setSubmitting(true);
    try {
      setSentMessage(await requestPasswordReset(email));
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <Link to="/login" className="mb-6 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to login
      </Link>
      {sentMessage ? (
        <div>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-100 text-primary">
            <MailCheck className="h-6 w-6" aria-hidden />
          </span>
          <h1 className="mt-4 text-2xl font-bold">Check your inbox</h1>
          <p className="mt-2 text-sm text-muted">{sentMessage} The link is valid for 30 minutes.</p>
          {import.meta.env.DEV && (
            <div className="mt-6">
              <Alert variant="info" title="Development mode">
                Email sending isn't set up yet, so the reset link is printed in the API server terminal.
              </Alert>
            </div>
          )}
        </div>
      ) : (
        <>
          <h1 className="text-2xl font-bold">Forgot your password?</h1>
          <p className="mt-1 text-sm text-muted">Enter your email and we'll send you a link to reset it.</p>
          <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-4">
            {formError && <Alert variant="error">{formError}</Alert>}
            <Input
              label="Email"
              type="email"
              icon={Mail}
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={error}
              placeholder="you@example.com"
              required
            />
            <Button type="submit" size="lg" loading={submitting} className="w-full">
              Send reset link
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
