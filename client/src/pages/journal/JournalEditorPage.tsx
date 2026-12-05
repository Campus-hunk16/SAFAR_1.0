import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ImagePlus, Lock, Trash2 } from 'lucide-react';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import FullPageLoader from '../../components/ui/FullPageLoader';
import { useToast } from '../../hooks/useToast';
import { journalApi, JOURNAL_MOODS, MOOD_EMOJI, type JournalInput, type JournalMood } from '../../services/socialService';
import { fetchTrips } from '../../services/tripService';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { capitalize } from '../../constants/travel';
import { todayYmd } from '../../utils/format';

type Form = Omit<JournalInput, 'destinationName'> & { destinationName: string };

export default function JournalEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const isNew = !id;
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState<Form | null>(
    isNew ? { title: '', content: '', entryDate: todayYmd(), mood: null, tripId: params.get('trip'), destinationName: '', images: [] } : null,
  );
  const [trips, setTrips] = useState<{ value: string; label: string }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchTrips({ limit: 50, sort: 'newest' })
      .then((r) => setTrips(r.items.map((t) => ({ value: t.id, label: t.title ? `${t.title} — ${t.destinationName}` : t.destinationName }))))
      .catch(() => setTrips([]));
    if (!id) return;
    journalApi
      .get(id)
      .then((e) => setForm({ title: e.title, content: e.content, entryDate: e.entryDate, mood: e.mood, tripId: e.tripId, destinationName: e.tripId ? '' : e.destinationName ?? '', images: e.images }))
      .catch((e) => setLoadError(getErrorMessage(e)));
  }, [id]);

  if (loadError) return <Alert variant="error">{loadError}</Alert>;
  if (!form) return <FullPageLoader label="Opening entry" />;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => (f ? { ...f, [k]: v } : f));
    setErrors((e) => ({ ...e, [k]: '' }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    const next: Record<string, string> = {};
    if (!form.title.trim()) next.title = 'Give this entry a title';
    if (!form.content.trim()) next.content = 'Write a few words';
    const images = form.images.map((u) => u.trim()).filter(Boolean);
    if (images.some((u) => !u.startsWith('https://'))) next.images = 'Photo links must start with https://';
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    setFormError(null);
    const body: JournalInput = { ...form, images, destinationName: form.tripId ? null : form.destinationName.trim() || null };
    try {
      const saved = isNew ? await journalApi.create(body) : await journalApi.update(id!, body);
      toast.success(isNew ? 'Saved to your journal' : 'Entry updated');
      navigate(`/journal/${saved.id}`, { replace: true });
    } catch (err) {
      const fe = getFieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      else setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-3xl space-y-5">
      <Link to={id ? `/journal/${id}` : '/journal'} className="inline-flex items-center gap-1 text-sm text-muted hover:text-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {id ? 'Back to entry' : 'Journal'}
      </Link>
      <header>
        <h1 className="text-2xl font-bold">{isNew ? 'New journal entry' : 'Edit entry'}</h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><Lock className="h-3.5 w-3.5" aria-hidden /> Only you can read this.</p>
      </header>
      {formError && <Alert variant="error">{formError}</Alert>}

      <Card className="space-y-4">
        <Input label="Title" required value={form.title} onChange={(e) => set('title', e.target.value)} error={errors.title} maxLength={150} placeholder="e.g. Chai with a stranger on the night train" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Date" type="date" value={form.entryDate} onChange={(e) => set('entryDate', e.target.value)} error={errors.entryDate} />
          <Select
            label="Trip (optional)"
            placeholder="Not linked to a trip"
            options={trips}
            value={form.tripId ?? ''}
            onChange={(e) => set('tripId', e.target.value || null)}
            error={errors.tripId}
          />
        </div>
        {!form.tripId && (
          <Input label="Place (optional)" value={form.destinationName} onChange={(e) => set('destinationName', e.target.value)} error={errors.destinationName} maxLength={150} placeholder="e.g. Gokarna" />
        )}
        <fieldset>
          <legend className="mb-2 text-sm font-medium">How were you feeling? <span className="font-normal text-muted">(optional)</span></legend>
          <div className="flex flex-wrap gap-2">
            {JOURNAL_MOODS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={form.mood === m}
                onClick={() => set('mood', form.mood === m ? null : (m as JournalMood))}
                className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${form.mood === m ? 'border-primary bg-primary text-white' : 'border-line bg-white hover:bg-primary-50'}`}
              >
                <span aria-hidden>{MOOD_EMOJI[m]}</span> {capitalize(m)}
              </button>
            ))}
          </div>
        </fieldset>
        <Textarea label="What happened?" required rows={10} value={form.content} onChange={(e) => set('content', e.target.value)} error={errors.content} maxLength={20000} />
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Photos</h2>
            <p className="text-sm text-muted">Paste up to 6 https:// links to your own photos (e.g. from your photo-sharing account). SAFAR doesn't store image files.</p>
          </div>
          {form.images.length < 6 && (
            <Button type="button" size="sm" variant="secondary" onClick={() => set('images', [...form.images, ''])}>
              <ImagePlus className="h-4 w-4" aria-hidden /> Add photo link
            </Button>
          )}
        </div>
        {errors.images && <p className="mb-2 text-sm text-red-600">{errors.images}</p>}
        <ul className="space-y-3">
          {form.images.map((url, i) => (
            <li key={i} className="flex items-end gap-3">
              {url.startsWith('https://') ? (
                <img src={url} alt="" referrerPolicy="no-referrer" className="h-14 w-20 shrink-0 rounded-lg object-cover" />
              ) : (
                <div className="h-14 w-20 shrink-0 rounded-lg bg-lavender" aria-hidden />
              )}
              <div className="flex-1">
                <Input label={`Photo ${i + 1} link`} type="url" value={url} placeholder="https://" maxLength={500} onChange={(e) => set('images', form.images.map((u, idx) => (idx === i ? e.target.value : u)))} />
              </div>
              <button type="button" onClick={() => set('images', form.images.filter((_, idx) => idx !== i))} className="mb-1 rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600" aria-label={`Remove photo ${i + 1}`}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => navigate(id ? `/journal/${id}` : '/journal')}>Cancel</Button>
        <Button type="submit" loading={saving}>{isNew ? 'Save entry' : 'Save changes'}</Button>
      </div>
    </form>
  );
}
