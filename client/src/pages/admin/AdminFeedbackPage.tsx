import { useState } from 'react';
import { Star } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { AdminPageHeader, FilterSelect, Pagination, TableShell, td, th } from '../../components/admin/AdminUi';
import { useAdminList } from '../../hooks/useAdminList';
import { useToast } from '../../hooks/useToast';
import { adminApi, type FeedbackItem } from '../../services/adminService';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { formatDate } from '../../utils/format';
import { FEEDBACK_STATUS, FEEDBACK_TYPES } from '../feedbackText';

export default function AdminFeedbackPage() {
  const toast = useToast();
  const list = useAdminList(adminApi.feedback);
  const [open, setOpen] = useState<FeedbackItem | null>(null);
  const [status, setStatus] = useState<FeedbackItem['status']>('new');
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const byStatus = (list.meta?.byStatus ?? {}) as Partial<Record<FeedbackItem['status'], number>>;

  function show(f: FeedbackItem) {
    setOpen(f);
    setStatus(f.status);
    setNote(f.adminNote ?? '');
    setNoteError(undefined);
  }

  async function save() {
    if (!open) return;
    setSaving(true);
    try {
      const updated = await adminApi.updateFeedback(open.id, { status, adminNote: note.trim() || null });
      list.setItems((items) => items?.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)) ?? null);
      toast.success('Feedback updated');
      setOpen(null);
      list.reload();
    } catch (e) {
      const fe = getFieldErrors(e);
      if (fe.adminNote) setNoteError(fe.adminNote);
      else toast.error(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <AdminPageHeader title="Feedback" description="Messages, bug reports and suggestions from travellers. The traveller sees the status and your note." />
      <div className="mb-4 flex flex-wrap gap-2">
        <FilterSelect
          label="Status"
          value={list.filters.status ?? ''}
          onChange={(v) => list.setFilter('status', v)}
          options={Object.entries(FEEDBACK_STATUS).map(([value, s]) => ({ value, label: `${s.label}${byStatus[value as FeedbackItem['status']] != null ? ` (${byStatus[value as FeedbackItem['status']]})` : ''}` }))}
        />
        <FilterSelect label="Type" value={list.filters.type ?? ''} onChange={(v) => list.setFilter('type', v)} options={Object.entries(FEEDBACK_TYPES).map(([value, label]) => ({ value, label }))} />
      </div>
      {list.error && <Alert variant="error">{list.error}</Alert>}
      {!list.items ? (
        <Spinner />
      ) : (
        <>
          <TableShell label="Feedback">
            <thead>
              <tr>
                <th className={th}>Subject</th>
                <th className={th}>From</th>
                <th className={th}>Type</th>
                <th className={th}>Rating</th>
                <th className={th}>Status</th>
                <th className={th}>Received</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((f) => (
                <tr key={f.id} className="cursor-pointer hover:bg-lavender/60" onClick={() => show(f)}>
                  <td className={td}>
                    <button type="button" className="text-left" onClick={(e) => { e.stopPropagation(); show(f); }}>
                      <span className="block font-medium">{f.subject}</span>
                      <span className="line-clamp-1 block text-xs text-muted">{f.message}</span>
                    </button>
                  </td>
                  <td className={td}>
                    <span className="block">{f.userName ?? 'Deleted account'}</span>
                    {f.userEmail && <span className="block text-xs text-muted">{f.userEmail}</span>}
                  </td>
                  <td className={td}>{FEEDBACK_TYPES[f.type]}</td>
                  <td className={td}>{f.rating ? <span className="inline-flex items-center gap-1">{f.rating}<Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-label="stars" /></span> : '—'}</td>
                  <td className={td}><Badge tone={FEEDBACK_STATUS[f.status].tone}>{FEEDBACK_STATUS[f.status].label}</Badge></td>
                  <td className={`${td} whitespace-nowrap text-muted`}>{formatDate(f.createdAt)}</td>
                </tr>
              ))}
              {!list.items.length && <tr><td className={`${td} text-muted`} colSpan={6}>No feedback matches.</td></tr>}
            </tbody>
          </TableShell>
          <Pagination meta={list.meta} onPage={list.setPage} />
        </>
      )}

      <Modal
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.subject ?? ''}
        description={open ? `${FEEDBACK_TYPES[open.type]} from ${open.userName ?? 'a deleted account'} · ${formatDate(open.createdAt)}` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(null)} disabled={saving}>Cancel</Button>
            <Button onClick={save} loading={saving}>Save</Button>
          </>
        }
      >
        {open && (
          <div className="space-y-4">
            {open.rating && <p className="text-sm">Rating: <strong>{open.rating} / 5</strong></p>}
            <p className="max-h-60 overflow-y-auto rounded-xl bg-lavender p-3 text-sm whitespace-pre-wrap">{open.message}</p>
            <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as FeedbackItem['status'])} options={Object.entries(FEEDBACK_STATUS).map(([value, s]) => ({ value, label: s.label }))} />
            <Textarea label="Note to the traveller" rows={3} value={note} onChange={(e) => { setNote(e.target.value); setNoteError(undefined); }} error={noteError} hint="Optional. The traveller can read this." maxLength={2000} />
          </div>
        )}
      </Modal>
    </div>
  );
}
