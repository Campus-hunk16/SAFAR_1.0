import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';
import { AdminPageHeader, FilterSelect, Pagination, TableShell, td, th } from '../../components/admin/AdminUi';
import { useAdminList } from '../../hooks/useAdminList';
import { adminApi } from '../../services/adminService';
import { describeAction } from './activityText';

const ENTITY_OPTIONS = ['user', 'destination', 'category', 'recommendation', 'feedback', 'report', 'post', 'comment', 'circle'].map((v) => ({ value: v, label: v.charAt(0).toUpperCase() + v.slice(1) }));

export default function AdminActivityPage() {
  const list = useAdminList(adminApi.activity, 25);
  return (
    <div>
      <AdminPageHeader title="Activity log" description="Every administrative change, newest first. Entries can't be edited or deleted." />
      <div className="mb-4 flex flex-wrap gap-2">
        <FilterSelect label="Area" value={list.filters.entityType ?? ''} onChange={(v) => list.setFilter('entityType', v)} options={ENTITY_OPTIONS} />
      </div>
      {list.error && <Alert variant="error">{list.error}</Alert>}
      {!list.items ? (
        <Spinner />
      ) : (
        <>
          <TableShell label="Admin activity">
            <thead>
              <tr>
                <th className={th}>When</th>
                <th className={th}>Admin</th>
                <th className={th}>Action</th>
                <th className={th}>IP</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((a) => (
                <tr key={a.id}>
                  <td className={`${td} whitespace-nowrap text-muted`}>{new Date(a.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                  <td className={td}>{a.adminName ?? '—'}</td>
                  <td className={td}>{describeAction(a)}</td>
                  <td className={`${td} text-muted`}>{a.ipAddress ?? '—'}</td>
                </tr>
              ))}
              {!list.items.length && (
                <tr>
                  <td className={`${td} text-muted`} colSpan={4}>
                    No entries.
                  </td>
                </tr>
              )}
            </tbody>
          </TableShell>
          <Pagination meta={list.meta} onPage={list.setPage} />
        </>
      )}
    </div>
  );
}
