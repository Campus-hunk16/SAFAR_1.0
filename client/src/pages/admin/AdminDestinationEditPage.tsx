import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ImagePlus, Trash2 } from 'lucide-react';
import Card, { CardHeader } from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import Button from '../../components/ui/Button';
import Chip from '../../components/ui/Chip';
import Alert from '../../components/ui/Alert';
import FullPageLoader from '../../components/ui/FullPageLoader';
import { AdminPageHeader } from '../../components/admin/AdminUi';
import { useToast } from '../../hooks/useToast';
import { adminApi, type AdminCategory, type DestinationForm, type DestinationImageInput } from '../../services/adminService';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { BUDGETS, INTERESTS, PERSONALITIES, TRAVEL_STYLES, capitalize } from '../../constants/travel';

/** Form state keeps list fields as one-item-per-line text and money as strings. */
interface FormState {
  name: string;
  slug: string;
  city: string;
  state: string;
  country: string;
  shortDescription: string;
  description: string;
  budgetLevel: string;
  estDailyBudgetMin: string;
  estDailyBudgetMax: string;
  bestTimeToVisit: string;
  attractions: string;
  activities: string;
  foodRecommendations: string;
  travelTips: string;
  personalities: string[];
  interests: string[];
  travelStyles: string[];
  categoryIds: string[];
  images: { url: string; alt: string; credit: string }[];
  isPublished: boolean;
}

const EMPTY: FormState = {
  name: '', slug: '', city: '', state: '', country: 'India', shortDescription: '', description: '', budgetLevel: 'moderate',
  estDailyBudgetMin: '', estDailyBudgetMax: '', bestTimeToVisit: '', attractions: '', activities: '', foodRecommendations: '',
  travelTips: '', personalities: [], interests: [], travelStyles: [], categoryIds: [], images: [], isPublished: true,
};

const LIST_FIELDS = [
  { key: 'attractions', label: 'Attractions' },
  { key: 'activities', label: 'Activities' },
  { key: 'foodRecommendations', label: 'Food to try' },
  { key: 'travelTips', label: 'Travel tips' },
] as const;

const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
const money = (s: string) => (s.trim() === '' ? null : Number(s));

function toPayload(f: FormState): DestinationForm {
  return {
    name: f.name,
    slug: f.slug.trim() || undefined,
    city: f.city || null,
    state: f.state || null,
    country: f.country,
    shortDescription: f.shortDescription,
    description: f.description,
    budgetLevel: f.budgetLevel,
    estDailyBudgetMin: money(f.estDailyBudgetMin),
    estDailyBudgetMax: money(f.estDailyBudgetMax),
    bestTimeToVisit: f.bestTimeToVisit || null,
    attractions: lines(f.attractions),
    activities: lines(f.activities),
    foodRecommendations: lines(f.foodRecommendations),
    travelTips: lines(f.travelTips),
    personalities: f.personalities,
    interests: f.interests,
    travelStyles: f.travelStyles,
    categoryIds: f.categoryIds,
    images: f.images.filter((i) => i.url.trim()).map<DestinationImageInput>((i) => ({ url: i.url.trim(), alt: i.alt, credit: i.credit || null })),
    isPublished: f.isPublished,
  };
}

export default function AdminDestinationEditPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState<FormState | null>(isNew ? EMPTY : null);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminApi.categories().then(setCategories).catch(() => setCategories([]));
    if (!id) return;
    adminApi
      .destination(id)
      .then((d) =>
        setForm({
          ...EMPTY,
          ...d,
          slug: d.slug,
          city: d.city ?? '',
          state: d.state ?? '',
          bestTimeToVisit: d.bestTimeToVisit ?? '',
          estDailyBudgetMin: d.estDailyBudgetMin ?? '',
          estDailyBudgetMax: d.estDailyBudgetMax ?? '',
          attractions: d.attractions.join('\n'),
          activities: d.activities.join('\n'),
          foodRecommendations: d.foodRecommendations.join('\n'),
          travelTips: d.travelTips.join('\n'),
          images: d.images.map((i) => ({ url: i.url, alt: i.alt, credit: i.credit ?? '' })),
        }),
      )
      .catch((e) => setLoadError(getErrorMessage(e)));
  }, [id]);

  if (loadError) return <Alert variant="error">{loadError}</Alert>;
  if (!form) return <FullPageLoader label="Loading destination" />;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => (f ? { ...f, [key]: value } : f));
    setErrors((e) => {
      if (!e[key as string]) return e;
      const next = { ...e };
      delete next[key as string];
      return next;
    });
  };
  const setImage = (i: number, patch: Partial<FormState['images'][number]>) =>
    set('images', form.images.map((img, idx) => (idx === i ? { ...img, ...patch } : img)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setFormError(null);
    setErrors({});
    try {
      const payload = toPayload(form);
      const saved = isNew ? await adminApi.createDestination(payload) : await adminApi.updateDestination(id!, payload);
      toast.success(isNew ? `${saved.name} created` : 'Changes saved');
      navigate('/admin/destinations');
    } catch (err) {
      const fe = getFieldErrors(err);
      setErrors(fe);
      setFormError(Object.keys(fe).length ? 'Please fix the highlighted fields.' : getErrorMessage(err));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  }

  const imageErrors = Object.entries(errors).filter(([k]) => k.startsWith('images'));

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <Link to="/admin/destinations" className="inline-flex items-center gap-1 text-sm text-muted hover:text-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All destinations
      </Link>
      <AdminPageHeader title={isNew ? 'New destination' : `Edit ${form.name}`} description="Only add facts you're confident about — no live prices, hours or availability." />
      {formError && <Alert variant="error">{formError}</Alert>}

      <Card>
        <CardHeader title="Basics" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Name" required value={form.name} onChange={(e) => set('name', e.target.value)} error={errors.name} maxLength={120} />
          <Input label="URL slug" value={form.slug} onChange={(e) => set('slug', e.target.value)} error={errors.slug} hint="Leave empty to create one from the name" maxLength={140} />
          <Input label="City" value={form.city} onChange={(e) => set('city', e.target.value)} error={errors.city} maxLength={100} />
          <Input label="State" value={form.state} onChange={(e) => set('state', e.target.value)} error={errors.state} maxLength={100} />
          <Input label="Country" required value={form.country} onChange={(e) => set('country', e.target.value)} error={errors.country} maxLength={100} />
          <Input label="Best time to visit" value={form.bestTimeToVisit} onChange={(e) => set('bestTimeToVisit', e.target.value)} error={errors.bestTimeToVisit} placeholder="e.g. October to March" maxLength={200} />
        </div>
        <div className="mt-4 space-y-4">
          <Textarea label="Short description" required rows={2} value={form.shortDescription} onChange={(e) => set('shortDescription', e.target.value)} error={errors.shortDescription} hint="10–300 characters, shown on cards" maxLength={300} />
          <Textarea label="Full description" required rows={6} value={form.description} onChange={(e) => set('description', e.target.value)} error={errors.description} hint="At least 30 characters" maxLength={5000} />
        </div>
      </Card>

      <Card>
        <CardHeader title="Budget" description="Rough daily guide for a solo traveller, in ₹" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Select label="Budget level" value={form.budgetLevel} onChange={(e) => set('budgetLevel', e.target.value)} options={BUDGETS.map((b) => ({ value: b.value, label: b.label }))} error={errors.budgetLevel} />
          <Input label="Daily minimum (₹)" type="number" min={0} step="0.01" inputMode="decimal" value={form.estDailyBudgetMin} onChange={(e) => set('estDailyBudgetMin', e.target.value)} error={errors.estDailyBudgetMin} />
          <Input label="Daily maximum (₹)" type="number" min={0} step="0.01" inputMode="decimal" value={form.estDailyBudgetMax} onChange={(e) => set('estDailyBudgetMax', e.target.value)} error={errors.estDailyBudgetMax} />
        </div>
      </Card>

      <Card>
        <CardHeader title="Things to do" description="One item per line" />
        <div className="grid gap-4 sm:grid-cols-2">
          {LIST_FIELDS.map(({ key, label }) => (
            <Textarea key={key} label={label} rows={5} value={form[key]} onChange={(e) => set(key, e.target.value)} error={errors[key]} />
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="Matching" description="Used to recommend this place to the right travellers" />
        <fieldset className="mb-5">
          <legend className="mb-2 text-sm font-medium">Categories</legend>
          {categories.length ? (
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <Chip key={c.id} selected={form.categoryIds.includes(c.id)} onToggle={() => set('categoryIds', toggle(form.categoryIds, c.id))}>{c.name}</Chip>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">No categories yet — add them on the Categories page.</p>
          )}
        </fieldset>
        <fieldset className="mb-5">
          <legend className="mb-2 text-sm font-medium">Travel personalities</legend>
          <div className="flex flex-wrap gap-2">
            {PERSONALITIES.map((p) => (
              <Chip key={p.value} selected={form.personalities.includes(p.value)} onToggle={() => set('personalities', toggle(form.personalities, p.value))}>{p.label}</Chip>
            ))}
          </div>
        </fieldset>
        <fieldset className="mb-5">
          <legend className="mb-2 text-sm font-medium">Interests</legend>
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((i) => (
              <Chip key={i} selected={form.interests.includes(i)} onToggle={() => set('interests', toggle(form.interests, i))}>{capitalize(i)}</Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Travel styles</legend>
          <div className="flex flex-wrap gap-2">
            {TRAVEL_STYLES.map((s) => (
              <Chip key={s} selected={form.travelStyles.includes(s)} onToggle={() => set('travelStyles', toggle(form.travelStyles, s))}>{capitalize(s)}</Chip>
            ))}
          </div>
        </fieldset>
      </Card>

      <Card>
        <CardHeader
          title="Images"
          description="https:// links only. The first image is the cover. Credit the photographer and licence."
          action={
            form.images.length < 10 && (
              <Button type="button" size="sm" variant="secondary" onClick={() => set('images', [...form.images, { url: '', alt: '', credit: '' }])}>
                <ImagePlus className="h-4 w-4" aria-hidden /> Add image
              </Button>
            )
          }
        />
        {imageErrors.length > 0 && (
          <Alert variant="error">
            {imageErrors.map(([k, v]) => {
              const n = Number(k.split('.')[1]);
              return <span key={k} className="block">{Number.isFinite(n) ? `Image ${n + 1}: ` : ''}{v}</span>;
            })}
          </Alert>
        )}
        {!form.images.length && <p className="text-sm text-muted">No images yet.</p>}
        <ul className="space-y-4">
          {form.images.map((img, i) => (
            <li key={i} className="flex flex-col gap-3 rounded-xl border border-line p-3 sm:flex-row">
              {img.url.startsWith('https://') ? (
                <img src={img.url} alt="" className="h-20 w-28 shrink-0 rounded-lg object-cover" />
              ) : (
                <div className="h-20 w-28 shrink-0 rounded-lg bg-lavender" aria-hidden />
              )}
              <div className="grid flex-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Input label={`Image ${i + 1} URL`} type="url" value={img.url} onChange={(e) => setImage(i, { url: e.target.value })} placeholder="https://" maxLength={1000} />
                </div>
                <Input label="Alt text" value={img.alt} onChange={(e) => setImage(i, { alt: e.target.value })} hint="Describe the photo" maxLength={200} />
                <Input label="Credit" value={img.credit} onChange={(e) => setImage(i, { credit: e.target.value })} placeholder="Photographer, licence" maxLength={200} />
              </div>
              <button type="button" onClick={() => set('images', form.images.filter((_, idx) => idx !== i))} className="self-start rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600" aria-label={`Remove image ${i + 1}`}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <label className="flex items-start gap-3">
          <input type="checkbox" checked={form.isPublished} onChange={(e) => set('isPublished', e.target.checked)} className="mt-1 h-4 w-4 accent-primary" />
          <span>
            <span className="block text-sm font-medium">Published</span>
            <span className="block text-sm text-muted">When off, the destination is hidden from Discover and recommendations.</span>
          </span>
        </label>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => navigate('/admin/destinations')}>Cancel</Button>
        <Button type="submit" loading={saving}>{isNew ? 'Create destination' : 'Save changes'}</Button>
      </div>
    </form>
  );
}
