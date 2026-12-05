import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import ButtonLink from '../../components/ui/ButtonLink';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { AdminPageHeader, FilterSelect, Pagination, SearchBox, TableShell, td, th } from '../../components/admin/AdminUi';
import { useAdminList } from '../../hooks/useAdminList';
import { useToast } from '../../hooks/useToast';
import { adminApi, type AdminDestinationRow } from '../../services/adminService';
import { getErrorMessage } from '../../services/api';
import { capitalize } from '../../constants/travel';
import { formatDate } from '../../utils/format';

export default function AdminDestinationsPage() {
  const toast = useToast();
  const list = useAdminList(adminApi.destinations);
  const [toDelete, setToDelete] = useState<AdminDestinationRow | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    try {
      await adminApi.deleteDestination(toDelete.id);
      toast.success(`${toDelete.name} deleted`);
      setToDelete(null);
      list.reload();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <AdminPageHeader
        title="Destinations"
        description="The places travellers can discover and plan trips to."
        action={
          <ButtonLink to="/admin/destinations/new">
            <Plus className="h-4 w-4" aria-hidden /> New destination
          </ButtonLink>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={list.search} onChange={list.setSearch} placeholder="Search name, city or state" />
        <FilterSelect
          label="Visibility"
          value={list.filters.published ?? ''}
          onChange={(v) => list.setFilter('published', v)}
          options={[{ value: 'true', label: 'Published' }, { value: 'false', label: 'Hidden (draft)' }]}
        />
      </div>
      {list.error && <Alert variant="error">{list.error}</Alert>}
      {!list.items ? (
        <Spinner />
      ) : (
        <>
          <TableShell label="Destinations">
            <thead>
              <tr>
                <th className={th}>Destination</th>
                <th className={th}>Budget</th>
                <th className={th}>Categories</th>
                <th className={th}>Saves · trips</th>
                <th className={th}>Visibility</th>
                <th className={th}>Updated</th>
                <th className={th}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((d) => (
                <tr key={d.id}>
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      {d.image ? (
                        <img src={d.image.url} alt="" className="h-10 w-14 shrink-0 rounded-lg object-cover" loading="lazy" />
                      ) : (
                        <div className="h-10 w-14 shrink-0 rounded-lg bg-lavender" aria-hidden />
                      )}
                      <div className="min-w-0">
                        <Link to={`/admin/destinations/${d.id}`} className="block truncate font-medium hover:text-primary">{d.name}</Link>
                        <span className="block truncate text-xs text-muted">{[d.city, d.state, d.country].filter(Boolean).join(', ')}</span>
                      </div>
                    </div>
                  </td>
                  <td className={td}>{capitalize(d.budgetLevel)}</td>
                  <td className={`${td} text-xs text-muted`}>{d.categories.map((c) => c.name).join(', ') || '—'}</td>
                  <td className={td}>{d.favoriteCount} · {d.tripCount}</td>
                  <td className={td}><Badge tone={d.isPublished ? 'success' : 'warning'}>{d.isPublished ? 'Published' : 'Hidden'}</Badge></td>
                  <td className={`${td} whitespace-nowrap text-muted`}>{formatDate(d.updatedAt)}</td>
                  <td className={td}>
                    <div className="flex justify-end gap-1">
                      {d.isPublished && (
                        <a href={`/destinations/${d.slug}`} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-muted hover:bg-primary-50 hover:text-ink" aria-label={`View ${d.name} on the site`}>
                          <ExternalLink className="h-4 w-4" aria-hidden />
                        </a>
                      )}
                      <Link to={`/admin/destinations/${d.id}`} className="rounded-lg p-2 text-muted hover:bg-primary-50 hover:text-ink" aria-label={`Edit ${d.name}`}>
                        <Pencil className="h-4 w-4" aria-hidden />
                      </Link>
                      <button type="button" onClick={() => setToDelete(d)} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${d.name}`}>
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!list.items.length && <tr><td className={`${td} text-muted`} colSpan={7}>No destinations match.</td></tr>}
            </tbody>
          </TableShell>
          <Pagination meta={list.meta} onPage={list.setPage} />
        </>
      )}

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={`Delete ${toDelete?.name ?? ''}?`}
        description="This can't be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)} disabled={busy}>Cancel</Button>
            <Button onClick={confirmDelete} loading={busy} className="bg-red-600 hover:bg-red-700">Delete</Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          It disappears from Discover and from {toDelete?.favoriteCount ?? 0} travellers' favourites. Existing trips keep their
          destination name. To hide it without deleting, edit it and turn off "Published" instead.
        </p>
      </Modal>
    </div>
  );
}
