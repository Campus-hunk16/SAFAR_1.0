import { useEffect, useState, type FormEvent } from 'react';
import { MessageSquareHeart, Star } from 'lucide-react';
import Card, { CardHeader } from '../components/ui/Card';
import Input from '../components/ui/Input';
import Textarea from '../components/ui/Textarea';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Alert from '../components/ui/Alert';
import Spinner from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import OptionCard from '../components/ui/OptionCard';
import { useToast } from '../hooks/useToast';
import { feedbackApi, type FeedbackItem } from '../services/adminService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { formatDate } from '../utils/format';
import { FEEDBACK_STATUS, FEEDBACK_TYPES } from './feedbackText';

type Errors = Partial<Record<'subject' | 'message' | 'rating' | 'type', string>>;

export default function FeedbackPage() {
  const toast = useToast();
  const [type, setType] = useState<FeedbackItem['type']>('feedback');
  const [rating, setRating] = useState<number | null>(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState<FeedbackItem[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  useEffect(() => {
    feedbackApi.mine().then(setHistory).catch((e) => setHistoryError(getErrorMessage(e)));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (subject.trim().length < 3) next.subject = 'Add a short subject (at least 3 characters)';
    if (message.trim().length < 10) next.message = 'Tell us a little more (at least 10 characters)';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;
    setSending(true);
    try {
      const created = await feedbackApi.submit({ type, rating, subject: subject.trim(), message: message.trim() });
      setHistory((h) => [created, ...(h ?? [])]);
      setSubject('');
      setMessage('');
      setRating(null);
      toast.success('Thanks! Your feedback reached the SAFAR team.');
    } catch (err) {
      const fe = getFieldErrors(err) as Errors;
      if (Object.keys(fe).length) setErrors(fe);
      else setFormError(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Send feedback</h1>
        <p className="mt-1 text-muted">Found a bug, have an idea, or want to tell us how SAFAR is working for you? A real person on the team reads every message.</p>
      </header>

      <Card>
        <form onSubmit={submit} noValidate className="space-y-5">
          {formError && <Alert variant="error">{formError}</Alert>}
          <fieldset>
            <legend className="mb-2 text-sm font-medium">What kind of message?</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(Object.keys(FEEDBACK_TYPES) as FeedbackItem['type'][]).map((t) => (
                <OptionCard key={t} selected={type === t} onSelect={() => setType(t)} title={FEEDBACK_TYPES[t]} />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">How would you rate SAFAR? <span className="font-normal text-muted">(optional)</span></legend>
            <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n} star${n > 1 ? 's' : ''}`}
                  onClick={() => setRating(rating === n ? null : n)}
                  className="rounded-lg p-1.5 hover:bg-primary-50"
                >
                  <Star className={`h-6 w-6 ${rating && n <= rating ? 'fill-amber-400 text-amber-400' : 'text-line'}`} aria-hidden />
                </button>
              ))}
              {rating && <span className="ml-2 text-sm text-muted">{rating} / 5</span>}
            </div>
            {errors.rating && <p className="mt-1 text-sm text-red-600">{errors.rating}</p>}
          </fieldset>
          <Input label="Subject" required value={subject} onChange={(e) => { setSubject(e.target.value); setErrors((x) => ({ ...x, subject: undefined })); }} error={errors.subject} maxLength={150} />
          <Textarea label="Message" required rows={6} value={message} onChange={(e) => { setMessage(e.target.value); setErrors((x) => ({ ...x, message: undefined })); }} error={errors.message} hint="Please don't include passwords or payment details." maxLength={4000} />
          <div className="flex justify-end">
            <Button type="submit" loading={sending}>Send feedback</Button>
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader title="Your messages" description="See when the team has reviewed them" />
        {historyError ? (
          <Alert variant="error">{historyError}</Alert>
        ) : !history ? (
          <Spinner />
        ) : !history.length ? (
          <EmptyState icon={MessageSquareHeart} title="Nothing sent yet" description="Your feedback and the team's replies will appear here." />
        ) : (
          <ul className="divide-y divide-line">
            {history.map((f) => (
              <li key={f.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{f.subject}</p>
                  <Badge tone={FEEDBACK_STATUS[f.status].tone}>{FEEDBACK_STATUS[f.status].label}</Badge>
                </div>
                <p className="mt-0.5 text-xs text-muted">{FEEDBACK_TYPES[f.type]} · {formatDate(f.createdAt)}{f.rating ? ` · ${f.rating}/5` : ''}</p>
                <p className="mt-2 line-clamp-3 text-sm whitespace-pre-wrap">{f.message}</p>
                {f.adminNote && (
                  <p className="mt-2 rounded-xl bg-lavender p-3 text-sm"><span className="font-medium">SAFAR team: </span>{f.adminNote}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
