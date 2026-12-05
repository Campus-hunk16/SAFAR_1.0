import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Textarea from '../../components/ui/Textarea';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { AdminPageHeader, TableShell, td, th } from '../../components/admin/AdminUi';
import { useToast } from '../../hooks/useToast';
import { adminApi, type AdminCategory } from '../../services/adminService';
import { getErrorMessage, getFieldErrors } from '../../services/api';

interface FormState {
  name: string;
  slug: string;
  description: string;
  icon: string;
  sortOrder: string;
}
const EMPTY: FormState = { name: '', slug: '', description: '', icon: '', sortOrder: '0' };

export default function AdminCategoriesPage() {
  const toast = useToast();
  const [items, setItems] = useState<AdminCategory[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminCategory | 'new' | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<AdminCategory | null>(null);

  const load = useCallback(() => {
    adminApi.categories().then(setItems).catch((e) => setError(getErrorMessage(e)));
  }, []);
  useEffect(load, [load]);

  function openForm(c: AdminCategory | 'new') {
    setEditing(c);
    setErrors({});
    setForm(c === 'new' ? EMPTY : { name: c.name, slug: c.slug, description: c.description ?? '', icon: c.icon ?? '', sortOrder: String(c.sortOrder) });
  }
  const set = (k: keyof FormState, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const body = {
      name: form.name,
      slug: form.slug.trim() || undefined,
      description: form.description || null,
      icon: form.icon.trim() || null,
      sortOrder: Number(form.sortOrder || 0),
    };
    try {
      if (editing === 'new') await adminApi.createCategory(body);
      else await adminApi.updateCategory(editing.id, body);
      toast.success(editing === 'new' ? 'Category created' : 'Category saved');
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
      await adminApi.deleteCategory(toDelete.id);
      toast.success(`${toDelete.name} deleted`);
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
        title="Categories"
        description="Groups used to filter destinations on Discover."
        action={<Button onClick={() => openForm('new')}><Plus className="h-4 w-4" aria-hidden /> New category</Button>}
      />
      {error && <Alert variant="error">{error}</Alert>}
      {!items ? (
        <Spinner />
      ) : (
        <TableShell label="Categories">
          <thead>
            <tr>
              <th className={th}>Order</th>
              <th className={th}>Name</th>
              <th className={th}>Description</th>
              <th className={th}>Destinations</th>
              <th className={th}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id}>
                <td className={`${td} text-muted`}>{c.sortOrder}</td>
                <td className={td}>
                  <span className="block font-medium">{c.name}</span>
                  <span className="block text-xs text-muted">/{c.slug}{c.icon ? ` · icon ${c.icon}` : ''}</span>
                </td>
                <td className={`${td} max-w-xs text-muted`}><span className="line-clamp-2">{c.description || '—'}</span></td>
                <td className={td}>{c.destinationCount}</td>
                <td className={td}>
                  <div className="flex justify-end gap-1">
                    <button type="button" onClick={() => openForm(c)} className="rounded-lg p-2 text-muted hover:bg-primary-50 hover:text-ink" aria-label={`Edit ${c.name}`}>
                      <Pencil className="h-4 w-4" aria-hidden />
                    </button>
                    <button type="button" onClick={() => setToDelete(c)} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${c.name}`}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!items.length && <tr><td className={`${td} text-muted`} colSpan={5}>No categories yet.</td></tr>}
          </tbody>
        </TableShell>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'New category' : 'Edit category'}>
        <form onSubmit={save} noValidate className="space-y-4">
          <Input label="Name" required value={form.name} onChange={(e) => set('name', e.target.value)} error={errors.name} maxLength={60} />
          <Input label="URL slug" value={form.slug} onChange={(e) => set('slug', e.target.value)} error={errors.slug} hint="Leave empty to create one from the name" maxLength={60} />
          <Textarea label="Description" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} error={errors.description} maxLength={500} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Icon" value={form.icon} onChange={(e) => set('icon', e.target.value)} error={errors.icon} hint="Lucide icon name, e.g. Mountain" maxLength={40} />
            <Input label="Sort order" type="number" min={0} max={999} value={form.sortOrder} onChange={(e) => set('sortOrder', e.target.value)} error={errors.sortOrder} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={`Delete ${toDelete?.name ?? ''}?`}
        description="This can't be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)} disabled={saving}>Cancel</Button>
            <Button onClick={confirmDelete} loading={saving} className="bg-red-600 hover:bg-red-700">Delete</Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          {toDelete?.destinationCount ? `${toDelete.destinationCount} destinations will no longer be in this category. The destinations themselves are kept.` : 'No destinations use this category.'}
        </p>
      </Modal>
    </div>
  );
}
