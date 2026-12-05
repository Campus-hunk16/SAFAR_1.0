import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { AdminPageHeader, TableShell, td, th } from '../../components/admin/AdminUi';
import { useToast } from '../../hooks/useToast';
import { adminApi, type AdminRecommendation } from '../../services/adminService';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { INTERESTS, PERSONALITIES, capitalize } from '../../constants/travel';

interface FormState {
  destinationId: string;
  title: string;
  reason: string;
  personality: string;
  interest: string;
  priority: string;
  isActive: boolean;
}
const EMPTY: FormState = { destinationId: '', title: '', reason: '', personality: '', interest: '', priority: '0', isActive: true };
const personalityLabel = (v: string | null) => PERSONALITIES.find((p) => p.value === v)?.label;

/** Curated picks shown to travellers whose personality / interest match. */
export default function AdminRecommendationsPage() {
  const toast = useToast();
  const [items, setItems] = useState<AdminRecommendation[] | null>(null);
  const [destinations, setDestinations] = useState<{ value: string; label: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminRecommendation | 'new' | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<AdminRecommendation | null>(null);

  const load = useCallback(() => {
    adminApi.recommendations().then(setItems).catch((e) => setError(getErrorMessage(e)));
  }, []);
  useEffect(() => {
    load();
    // The API pages at 50; walk every page so the picker lists all destinations.
    (async () => {
      const all: { value: string; label: string }[] = [];
      for (let page = 1; ; page++) {
        const r = await adminApi.destinations({ limit: 50, page });
        all.push(...r.items.map((d) => ({ value: d.id, label: d.isPublished ? d.name : `${d.name} (hidden)` })));
        if (page >= r.meta.totalPages) break;
      }
      setDestinations(all.sort((a, b) => a.label.localeCompare(b.label)));
    })().catch(() => setDestinations([]));
  }, [load]);

  function openForm(r: AdminRecommendation | 'new') {
    setEditing(r);
    setErrors({});
    setForm(
      r === 'new'
        ? EMPTY
        : { destinationId: r.destinationId, title: r.title, reason: r.reason ?? '', personality: r.personality ?? '', interest: r.interest ?? '', priority: String(r.priority), isActive: r.isActive },
    );
  }
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    if (!form.destinationId) {
      setErrors({ destinationId: 'Choose a destination' });
      return;
    }
    setSaving(true);
    const body = {
      destinationId: form.destinationId,
      title: form.title,
      reason: form.reason || null,
      personality: form.personality || null,
      interest: form.interest || null,
      priority: Number(form.priority || 0),
      isActive: form.isActive,
    };
    try {
      if (editing === 'new') await adminApi.createRecommendation(body);
      else await adminApi.updateRecommendation(editing.id, body);
      toast.success('Recommendation saved');
      setEditing(null);
      load();
    } catch (err) {
      const fe = getFieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      else toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setSaving(true);
    try {
      await adminApi.deleteRecommendation(toDelete.id);
      toast.success('Recommendation deleted');
      setToDelete(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <AdminPageHeader
        title="Recommendations"
        description="Hand-picked destinations for travellers with a matching personality or interest. Higher priority shows first."
        action={<Button onClick={() => openForm('new')} disabled={!destinations.length}><Plus className="h-4 w-4" aria-hidden /> New recommendation</Button>}
      />
      {error && <Alert variant="error">{error}</Alert>}
      {!items ? (
        <Spinner />
      ) : (
        <TableShell label="Recommendations">
          <thead>
            <tr>
              <th className={th}>Recommendation</th>
              <th className={th}>Destination</th>
              <th className={th}>For</th>
              <th className={th}>Priority</th>
              <th className={th}>State</th>
              <th className={th}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id}>
                <td className={td}>
                  <span className="block font-medium">{r.title}</span>
                  {r.reason && <span className="line-clamp-1 block text-xs text-muted">{r.reason}</span>}
                </td>
                <td className={td}>{r.destinationName}</td>
                <td className={`${td} text-xs text-muted`}>{[personalityLabel(r.personality), r.interest && capitalize(r.interest)].filter(Boolean).join(' · ') || 'Everyone'}</td>
                <td className={td}>{r.priority}</td>
                <td className={td}><Badge tone={r.isActive ? 'success' : 'neutral'}>{r.isActive ? 'Active' : 'Paused'}</Badge></td>
                <td className={td}>
                  <div className="flex justify-end gap-1">
                    <button type="button" onClick={() => openForm(r)} className="rounded-lg p-2 text-muted hover:bg-primary-50 hover:text-ink" aria-label={`Edit ${r.title}`}>
                      <Pencil className="h-4 w-4" aria-hidden />
                    </button>
                    <button type="button" onClick={() => setToDelete(r)} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${r.title}`}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!items.length && <tr><td className={`${td} text-muted`} colSpan={6}>No recommendations yet.</td></tr>}
          </tbody>
        </TableShell>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'New recommendation' : 'Edit recommendation'}>
        <form onSubmit={save} noValidate className="space-y-4">
          <Select label="Destination" required placeholder="Choose a destination" options={destinations} value={form.destinationId} onChange={(e) => set('destinationId', e.target.value)} error={errors.destinationId} />
          <Input label="Title" required value={form.title} onChange={(e) => set('title', e.target.value)} error={errors.title} placeholder="e.g. Quiet mountain mornings" maxLength={150} />
          <Textarea label="Why it fits" rows={3} value={form.reason} onChange={(e) => set('reason', e.target.value)} error={errors.reason} maxLength={1000} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Personality" placeholder="Any personality" options={PERSONALITIES.map((p) => ({ value: p.value, label: p.label }))} value={form.personality} onChange={(e) => set('personality', e.target.value)} error={errors.personality} />
            <Select label="Interest" placeholder="Any interest" options={INTERESTS.map((i) => ({ value: i, label: capitalize(i) }))} value={form.interest} onChange={(e) => set('interest', e.target.value)} error={errors.interest} />
          </div>
          <Input label="Priority" type="number" min={0} max={100} value={form.priority} onChange={(e) => set('priority', e.target.value)} error={errors.priority} hint="0–100" />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.isActive} onChange={(e) => set('isActive', e.target.checked)} className="h-4 w-4 accent-primary" /> Active
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Delete recommendation?"
        description="This can't be undone. To stop showing it temporarily, edit it and untick Active."
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)} disabled={saving}>Cancel</Button>
            <Button onClick={confirmDelete} loading={saving} className="bg-red-600 hover:bg-red-700">Delete</Button>
          </>
        }
      >
        <p className="text-sm">{toDelete?.title}</p>
      </Modal>
    </div>
  );
}
