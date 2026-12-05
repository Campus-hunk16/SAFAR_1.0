import { useState } from 'react';
import { ShieldCheck, ShieldOff, UserCheck, UserX } from 'lucide-react';
import Avatar from '../../components/Avatar';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { AdminPageHeader, FilterSelect, Pagination, SearchBox, TableShell, td, th } from '../../components/admin/AdminUi';
import { useAdminList } from '../../hooks/useAdminList';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { adminApi, type AdminUser, type AdminUserDetail } from '../../services/adminService';
import { getErrorMessage } from '../../services/api';
import { PERSONALITIES, humanize } from '../../constants/travel';
import { formatDate } from '../../utils/format';

type PendingAction = { kind: 'status'; value: AdminUser['status'] } | { kind: 'role'; value: AdminUser['role'] };

export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const list = useAdminList(adminApi.users);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);

  async function open(u: AdminUser) {
    setLoadingId(u.id);
    try {
      setDetail(await adminApi.user(u.id));
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setLoadingId(null);
    }
  }

  async function confirm() {
    if (!detail || !pending) return;
    setBusy(true);
    try {
      const updated = pending.kind === 'status' ? await adminApi.setUserStatus(detail.id, pending.value) : await adminApi.setUserRole(detail.id, pending.value as AdminUser['role']);
      setDetail(updated);
      list.setItems((items) => items?.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)) ?? null);
      toast.success('User updated');
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  const isSelf = detail?.id === me?.id;
  const pendingText = !pending || !detail ? '' :
    pending.kind === 'status'
      ? pending.value === 'suspended'
        ? `${detail.fullName} will be signed out everywhere and won't be able to log in until reactivated.`
        : `${detail.fullName} will be able to log in again.`
      : pending.value === 'admin'
        ? `${detail.fullName} will get full access to this admin panel.`
        : `${detail.fullName} will lose access to the admin panel.`;

  return (
    <div>
      <AdminPageHeader title="Users" description="Search travellers, review accounts, suspend or change roles." />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={list.search} onChange={list.setSearch} placeholder="Search name or email" />
        <FilterSelect label="Role" value={list.filters.role ?? ''} onChange={(v) => list.setFilter('role', v)} options={[{ value: 'user', label: 'Traveller' }, { value: 'admin', label: 'Admin' }]} />
        <FilterSelect label="Status" value={list.filters.status ?? ''} onChange={(v) => list.setFilter('status', v)} options={[{ value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }]} />
      </div>
      {list.error && <Alert variant="error">{list.error}</Alert>}
      {!list.items ? (
        <Spinner />
      ) : (
        <>
          <TableShell label="Users">
            <thead>
              <tr>
                <th className={th}>Traveller</th>
                <th className={th}>Role</th>
                <th className={th}>Status</th>
                <th className={th}>Trips</th>
                <th className={th}>Joined</th>
                <th className={th}>Last login</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((u) => (
                <tr key={u.id} className="cursor-pointer hover:bg-lavender/60" onClick={() => open(u)}>
                  <td className={td}>
                    <button type="button" className="flex items-center gap-3 text-left" onClick={(e) => { e.stopPropagation(); void open(u); }} aria-label={`Open ${u.fullName}`}>
                      <Avatar avatar={u.avatar} name={u.fullName} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{u.fullName}{u.id === me?.id && <span className="ml-1 text-xs text-muted">(you)</span>}</span>
                        <span className="block truncate text-xs text-muted">{u.email}</span>
                      </span>
                      {loadingId === u.id && <Spinner className="h-4 w-4" />}
                    </button>
                  </td>
                  <td className={td}><Badge tone={u.role === 'admin' ? 'primary' : 'neutral'}>{u.role === 'admin' ? 'Admin' : 'Traveller'}</Badge></td>
                  <td className={td}><Badge tone={u.status === 'active' ? 'success' : 'danger'}>{u.status === 'active' ? 'Active' : 'Suspended'}</Badge></td>
                  <td className={td}>{u.tripCount}</td>
                  <td className={`${td} whitespace-nowrap text-muted`}>{formatDate(u.createdAt)}</td>
                  <td className={`${td} whitespace-nowrap text-muted`}>{u.lastLoginAt ? formatDate(u.lastLoginAt) : 'Never'}</td>
                </tr>
              ))}
              {!list.items.length && <tr><td className={`${td} text-muted`} colSpan={6}>No users match.</td></tr>}
            </tbody>
          </TableShell>
          <Pagination meta={list.meta} onPage={list.setPage} />
        </>
      )}

      {/* Stays open under the confirmation dialog (native <dialog>s stack), so the selected user is kept. */}
      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.fullName ?? ''} description={detail?.email}>
        {detail && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge tone={detail.role === 'admin' ? 'primary' : 'neutral'}>{detail.role === 'admin' ? 'Admin' : 'Traveller'}</Badge>
              <Badge tone={detail.status === 'active' ? 'success' : 'danger'}>{detail.status === 'active' ? 'Active' : 'Suspended'}</Badge>
              {!detail.onboardingCompleted && <Badge tone="warning">Onboarding not finished</Badge>}
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              <dt className="text-muted">Personality</dt><dd>{PERSONALITIES.find((p) => p.value === detail.travelPersonality)?.label ?? '—'}</dd>
              <dt className="text-muted">Home city</dt><dd>{detail.homeCity ?? '—'}</dd>
              <dt className="text-muted">Pace / budget</dt><dd>{[humanize(detail.travelPace), humanize(detail.preferredBudget)].filter(Boolean).join(' · ') || '—'}</dd>
              <dt className="text-muted">Trips · favourites</dt><dd>{detail.tripCount} · {detail.favoriteCount}</dd>
              <dt className="text-muted">Shivi chats · feedback</dt><dd>{detail.chatCount} · {detail.feedbackCount}</dd>
              <dt className="text-muted">Signed-in sessions</dt><dd>{detail.activeSessions}</dd>
              <dt className="text-muted">Joined</dt><dd>{formatDate(detail.createdAt)}</dd>
            </dl>
            {isSelf ? (
              <Alert variant="info">You can't change your own role or status — ask another admin.</Alert>
            ) : (
              <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                {detail.status === 'active' ? (
                  <Button variant="secondary" className="text-red-600" onClick={() => setPending({ kind: 'status', value: 'suspended' })}><UserX className="h-4 w-4" aria-hidden /> Suspend</Button>
                ) : (
                  <Button variant="secondary" onClick={() => setPending({ kind: 'status', value: 'active' })}><UserCheck className="h-4 w-4" aria-hidden /> Reactivate</Button>
                )}
                {detail.role === 'user' ? (
                  <Button variant="secondary" onClick={() => setPending({ kind: 'role', value: 'admin' })}><ShieldCheck className="h-4 w-4" aria-hidden /> Make admin</Button>
                ) : (
                  <Button variant="secondary" onClick={() => setPending({ kind: 'role', value: 'user' })}><ShieldOff className="h-4 w-4" aria-hidden /> Remove admin</Button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={!!pending}
        onClose={() => setPending(null)}
        title="Are you sure?"
        description={pendingText}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPending(null)} disabled={busy}>Cancel</Button>
            <Button onClick={confirm} loading={busy} className={pending?.value === 'suspended' ? 'bg-red-600 hover:bg-red-700' : ''}>Confirm</Button>
          </>
        }
      >
        <p className="text-sm text-muted">This change is recorded in the activity log.</p>
      </Modal>
    </div>
  );
}
