import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import FullPageLoader from '../../components/ui/FullPageLoader';
import { SafetyNote, useDestinationOptions } from '../../components/social/SocialBits';
import { useToast } from '../../hooks/useToast';
import { circlesApi, type CircleInput } from '../../services/socialService';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { INTERESTS, capitalize } from '../../constants/travel';
import { todayYmd } from '../../utils/format';

type Form = Omit<CircleInput, 'maxMembers' | 'meetingPoint'> & { maxMembers: string; meetingPoint: string };
const EMPTY: Form = { title: '', description: '', interest: '', city: '', destinationId: null, activityDate: '', meetingPoint: '', maxMembers: '6' };

export default function CircleFormPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const toast = useToast();
  const destinations = useDestinationOptions();
  const [form, setForm] = useState<Form | null>(isNew ? EMPTY : null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    circlesApi
      .get(id)
      .then((c) => {
        if (c.myRole !== 'host') throw new Error('Only the host can edit this circle.');
        setForm({ title: c.title, description: c.description, interest: c.interest, city: c.city, destinationId: c.destination?.id ?? null, activityDate: c.activityDate, meetingPoint: c.meetingPoint ?? '', maxMembers: String(c.maxMembers) });
      })
      .catch((e) => setLoadError(e instanceof Error && !('isAxiosError' in e) ? e.message : getErrorMessage(e)));
  }, [id]);

  if (loadError) return <Alert variant="error">{loadError}</Alert>;
  if (!form) return <FullPageLoader label="Opening circle" />;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => (f ? { ...f, [k]: v } : f));
    setErrors((e) => ({ ...e, [k]: '' }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    const next: Record<string, string> = {};
    if (form.title.trim().length < 3) next.title = 'Use at least 3 characters';
    if (form.description.trim().length < 10) next.description = 'Use at least 10 characters';
    if (!form.interest) next.interest = 'Choose an activity type';
    if (form.city.trim().length < 2) next.city = 'Where will it happen?';
    if (!form.activityDate) next.activityDate = 'Pick a date';
    else if (form.activityDate < todayYmd()) next.activityDate = 'Pick today or a future date';
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    setFormError(null);
    const body: CircleInput = { ...form, title: form.title.trim(), description: form.description.trim(), city: form.city.trim(), meetingPoint: form.meetingPoint.trim() || null, maxMembers: Number(form.maxMembers) };
    try {
      const saved = isNew ? await circlesApi.create(body) : await circlesApi.update(id!, body);
      toast.success(isNew ? 'Your circle is live' : 'Circle updated');
      navigate(`/community/circles/${saved.id}`, { replace: true });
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
      <Link to={id ? `/community/circles/${id}` : '/community/circles'} className="inline-flex items-center gap-1 text-sm text-muted hover:text-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {id ? 'Back to circle' : 'Travel circles'}
      </Link>
      <h1 className="text-2xl font-bold">{isNew ? 'Start a travel circle' : 'Edit circle'}</h1>
      <SafetyNote variant="circles" />
      {formError && <Alert variant="error">{formError}</Alert>}

      <Card className="space-y-4">
        <Input label="What's the plan?" required value={form.title} onChange={(e) => set('title', e.target.value)} error={errors.title} maxLength={150} placeholder="e.g. Sunrise photo walk at Hemakuta Hill" />
        <Textarea label="Details" required rows={4} value={form.description} onChange={(e) => set('description', e.target.value)} error={errors.description} maxLength={2000} hint="Pace, timing, rough cost, what to bring. Keep it to one activity on one day." />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Activity type" required placeholder="Choose one" options={INTERESTS.map((i) => ({ value: i, label: capitalize(i) }))} value={form.interest} onChange={(e) => set('interest', e.target.value)} error={errors.interest} />
          <Input label="Date" type="date" required min={todayYmd()} value={form.activityDate} onChange={(e) => set('activityDate', e.target.value)} error={errors.activityDate} />
          <Input label="City or town" required value={form.city} onChange={(e) => set('city', e.target.value)} error={errors.city} maxLength={120} />
          <Select label="SAFAR destination (optional)" placeholder="None" options={destinations} value={form.destinationId ?? ''} onChange={(e) => set('destinationId', e.target.value || null)} error={errors.destinationId} />
          <Input label="Group size (including you)" type="number" min={2} max={20} value={form.maxMembers} onChange={(e) => set('maxMembers', e.target.value)} error={errors.maxMembers} hint="2–20 people" />
        </div>
        <Input
          label="Public meeting point (optional)"
          value={form.meetingPoint}
          onChange={(e) => set('meetingPoint', e.target.value)}
          error={errors.meetingPoint}
          maxLength={200}
          placeholder="e.g. Main gate of Virupaksha Temple"
          hint="A busy public landmark — never your hotel, room or home. Only members can see it."
        />
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => navigate(id ? `/community/circles/${id}` : '/community/circles')}>Cancel</Button>
        <Button type="submit" loading={saving}>{isNew ? 'Create circle' : 'Save changes'}</Button>
      </div>
    </form>
  );
}
