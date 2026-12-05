import { useState, type FormEvent } from 'react';
import Input from '../ui/Input';
import Select from '../ui/Select';
import Textarea from '../ui/Textarea';
import Button from '../ui/Button';
import Chip from '../ui/Chip';
import { INTERESTS, capitalize } from '../../constants/travel';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import type { PostInput } from '../../services/socialService';
import { useDestinationOptions } from './SocialBits';

const EMPTY: PostInput = { title: '', content: '', tags: [], destinationId: null };

/** Create / edit a community post. Validation mirrors the server's rules. */
export default function PostForm({ initial, submitLabel, onSubmit, onCancel }: { initial?: PostInput; submitLabel: string; onSubmit: (v: PostInput) => Promise<void>; onCancel: () => void }) {
  const destinations = useDestinationOptions();
  const [form, setForm] = useState<PostInput>(initial ?? EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof PostInput>(k: K, v: PostInput[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (form.title.trim().length < 3) next.title = 'Use at least 3 characters';
    if (form.content.trim().length < 10) next.content = 'Use at least 10 characters';
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    setFormError(null);
    try {
      await onSubmit({ ...form, title: form.title.trim(), content: form.content.trim() });
    } catch (err) {
      const fe = getFieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      else setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{formError}</p>}
      <Input label="Title" required value={form.title} onChange={(e) => set('title', e.target.value)} error={errors.title} maxLength={150} placeholder="e.g. Is the Hampi–Goa night bus OK for solo travellers?" />
      <Textarea label="Your post" required rows={6} value={form.content} onChange={(e) => set('content', e.target.value)} error={errors.content} maxLength={5000} hint="Don't share phone numbers, your hotel or your live location." />
      <Select label="Destination (optional)" placeholder="None" options={destinations} value={form.destinationId ?? ''} onChange={(e) => set('destinationId', e.target.value || null)} error={errors.destinationId} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Tags <span className="font-normal text-muted">(up to 5)</span></legend>
        <div className="flex flex-wrap gap-2">
          {INTERESTS.map((t) => (
            <Chip
              key={t}
              selected={form.tags.includes(t)}
              onToggle={() =>
                setForm((f) => ({ ...f, tags: f.tags.includes(t) ? f.tags.filter((x) => x !== t) : f.tags.length < 5 ? [...f.tags, t] : f.tags }))
              }
            >
              {capitalize(t)}
            </Chip>
          ))}
        </div>
        {errors.tags && <p className="mt-1 text-sm text-red-600">{errors.tags}</p>}
      </fieldset>
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={saving}>{submitLabel}</Button>
      </div>
    </form>
  );
}
