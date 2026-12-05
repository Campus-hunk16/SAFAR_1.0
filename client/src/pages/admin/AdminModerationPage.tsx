import { useState } from 'react';
import { Link } from 'react-router-dom';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { AdminPageHeader, FilterSelect, Pagination, SearchBox, TableShell, td, th } from '../../components/admin/AdminUi';
import { useAdminList } from '../../hooks/useAdminList';
import { useToast } from '../../hooks/useToast';
import { moderationApi, type AdminCircle, type AdminPost, type ContentReport } from '../../services/adminService';
import { REPORT_REASONS } from '../../services/socialService';
import { getErrorMessage } from '../../services/api';
import { capitalize } from '../../constants/travel';
import { formatDate, formatDateOnly } from '../../utils/format';

type Tab = 'reports' | 'posts' | 'circles';
type Action = { label: string; danger?: boolean; description: string; run: () => Promise<unknown> };

const REASON = Object.fromEntries(REPORT_REASONS.map((r) => [r.value, r.label]));
const STATUS_TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral' | 'primary'> = {
  open: 'primary', reviewed: 'neutral', actioned: 'success', dismissed: 'neutral',
  published: 'success', hidden: 'warning', removed: 'danger', closed: 'warning', cancelled: 'neutral', completed: 'neutral',
};
const smallBtn = 'rounded-lg border border-line px-2 py-1 text-xs font-medium hover:bg-primary-50';

export default function AdminModerationPage() {
  const [tab, setTab] = useState<Tab>('reports');
  const toast = useToast();
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const reports = useAdminList(moderationApi.reports);
  const posts = useAdminList(moderationApi.posts);
  const circles = useAdminList(moderationApi.circles);

  async function confirm() {
    if (!action) return;
    setBusy(true);
    try {
      await action.run();
      toast.success('Done — recorded in the activity log');
      setAction(null);
      reports.reload();
      posts.reload();
      circles.reload();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const reportActions = (r: ContentReport) => {
    const out: (Action & { key: string })[] = [];
    if (r.contentType === 'post' || r.contentType === 'comment') {
      const set = r.contentType === 'post' ? moderationApi.setPostStatus : moderationApi.setCommentStatus;
      if (r.targetStatus === 'published') out.push({ key: 'hide', label: 'Hide', description: `Hides this ${r.contentType} from everyone except its author. Open reports on it are closed.`, run: () => set(r.contentId, 'hidden') });
      if (r.targetStatus !== 'removed') out.push({ key: 'remove', label: 'Remove', danger: true, description: `Removes this ${r.contentType} for everyone, including its author.`, run: () => set(r.contentId, 'removed') });
    }
    if (r.contentType === 'circle' && r.targetStatus !== 'removed') {
      out.push({ key: 'remove', label: 'Remove circle', danger: true, description: 'Removes the circle for everyone, including its members.', run: () => moderationApi.setCircleStatus(r.contentId, 'removed') });
    }
    if (r.status === 'open') {
      out.push({ key: 'reviewed', label: 'Mark reviewed', description: 'Keeps the content as it is and marks this report as reviewed.', run: () => moderationApi.resolveReport(r.id, 'reviewed') });
      out.push({ key: 'dismiss', label: 'Dismiss', description: 'Closes this report without changing anything.', run: () => moderationApi.resolveReport(r.id, 'dismissed') });
    }
    return out;
  };

  const tabBtn = (t: Tab, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === t}
      onClick={() => setTab(t)}
      className={`rounded-xl px-4 py-2 text-sm font-medium ${tab === t ? 'bg-primary text-white' : 'text-muted hover:bg-primary-50'}`}
    >
      {label}
    </button>
  );
  const openCount = (reports.meta?.byStatus as Record<string, number> | undefined)?.open ?? 0;

  return (
    <div>
      <AdminPageHeader title="Moderation" description="Reports from travellers, community posts and travel circles. Every action is recorded in the activity log." />
      <div role="tablist" className="mb-4 flex flex-wrap gap-1">
        {tabBtn('reports', `Reports${openCount ? ` (${openCount} open)` : ''}`)}
        {tabBtn('posts', 'Posts')}
        {tabBtn('circles', 'Circles')}
      </div>

      {tab === 'reports' && (
        <section role="tabpanel">
          <div className="mb-4 flex flex-wrap gap-2">
            <FilterSelect label="Status" value={reports.filters.status ?? ''} onChange={(v) => reports.setFilter('status', v)} options={['open', 'reviewed', 'actioned', 'dismissed'].map((s) => ({ value: s, label: capitalize(s) }))} />
            <FilterSelect label="Type" value={reports.filters.contentType ?? ''} onChange={(v) => reports.setFilter('contentType', v)} options={['post', 'comment', 'circle', 'user'].map((s) => ({ value: s, label: capitalize(s) }))} />
          </div>
          {reports.error && <Alert variant="error">{reports.error}</Alert>}
          {!reports.items ? <Spinner /> : (
            <>
              <TableShell label="Reports">
                <thead><tr><th className={th}>Reported</th><th className={th}>Reason</th><th className={th}>Reporter</th><th className={th}>Status</th><th className={th}>Actions</th></tr></thead>
                <tbody>
                  {reports.items.map((r) => (
                    <tr key={r.id}>
                      <td className={`${td} max-w-xs`}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="neutral">{capitalize(r.contentType)}</Badge>
                          {r.targetStatus && <Badge tone={STATUS_TONE[r.targetStatus] ?? 'neutral'}>{r.targetStatus}</Badge>}
                          {r.reportCount > 1 && <Badge tone="warning">{r.reportCount} reports</Badge>}
                        </div>
                        <p className="mt-1 font-medium">{r.targetTitle ?? 'Deleted content'}</p>
                        {r.targetText && r.contentType !== 'user' && <p className="line-clamp-2 text-xs text-muted">{r.targetText}</p>}
                        {r.ownerEmail && <p className="mt-1 text-xs text-muted">By {r.ownerName} · {r.ownerEmail}</p>}
                        {r.contentType === 'user' && <p className="mt-1 text-xs"><Link to="/admin/users" className="text-primary hover:underline">Review or suspend on the Users page</Link></p>}
                      </td>
                      <td className={`${td} max-w-[14rem]`}>
                        <p>{REASON[r.reason] ?? r.reason}</p>
                        {r.details && <p className="line-clamp-3 text-xs text-muted">“{r.details}”</p>}
                      </td>
                      <td className={`${td} text-xs`}><p>{r.reporterName}</p><p className="text-muted">{formatDate(r.createdAt)}</p></td>
                      <td className={td}><Badge tone={STATUS_TONE[r.status]}>{capitalize(r.status)}</Badge></td>
                      <td className={td}>
                        <div className="flex flex-wrap gap-1">
                          {reportActions(r).map(({ key, ...a }) => (
                            <button key={key} type="button" className={`${smallBtn} ${a.danger ? 'text-red-600' : ''}`} onClick={() => setAction(a)}>{a.label}</button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!reports.items.length && <tr><td className={`${td} text-muted`} colSpan={5}>No reports. 🎉</td></tr>}
                </tbody>
              </TableShell>
              <Pagination meta={reports.meta} onPage={reports.setPage} />
            </>
          )}
        </section>
      )}

      {tab === 'posts' && (
        <section role="tabpanel">
          <div className="mb-4 flex flex-wrap gap-2">
            <SearchBox value={posts.search} onChange={posts.setSearch} placeholder="Search posts or authors" />
            <FilterSelect label="Status" value={posts.filters.status ?? ''} onChange={(v) => posts.setFilter('status', v)} options={['published', 'hidden', 'removed'].map((s) => ({ value: s, label: capitalize(s) }))} />
          </div>
          {posts.error && <Alert variant="error">{posts.error}</Alert>}
          {!posts.items ? <Spinner /> : (
            <>
              <TableShell label="Community posts">
                <thead><tr><th className={th}>Post</th><th className={th}>Author</th><th className={th}>Activity</th><th className={th}>Status</th><th className={th}>Actions</th></tr></thead>
                <tbody>
                  {posts.items.map((p: AdminPost) => (
                    <tr key={p.id}>
                      <td className={`${td} max-w-sm`}><p className="font-medium">{p.title}</p><p className="line-clamp-2 text-xs text-muted">{p.excerpt}</p></td>
                      <td className={`${td} text-xs`}><p>{p.authorName}</p><p className="text-muted">{p.authorEmail}</p></td>
                      <td className={`${td} text-xs text-muted`}>{p.likeCount} likes · {p.commentCount} comments{p.openReports > 0 && <Badge tone="warning">{p.openReports} open reports</Badge>}<br />{formatDate(p.createdAt)}</td>
                      <td className={td}><Badge tone={STATUS_TONE[p.status]}>{capitalize(p.status)}</Badge></td>
                      <td className={td}>
                        <div className="flex flex-wrap gap-1">
                          {p.status !== 'published' && <button type="button" className={smallBtn} onClick={() => setAction({ label: 'Restore', description: 'Makes the post visible to everyone again.', run: () => moderationApi.setPostStatus(p.id, 'published') })}>Restore</button>}
                          {p.status === 'published' && <button type="button" className={smallBtn} onClick={() => setAction({ label: 'Hide', description: 'Hides the post from everyone except its author.', run: () => moderationApi.setPostStatus(p.id, 'hidden') })}>Hide</button>}
                          {p.status !== 'removed' && <button type="button" className={`${smallBtn} text-red-600`} onClick={() => setAction({ label: 'Remove', danger: true, description: 'Removes the post for everyone, including its author.', run: () => moderationApi.setPostStatus(p.id, 'removed') })}>Remove</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!posts.items.length && <tr><td className={`${td} text-muted`} colSpan={5}>No posts.</td></tr>}
                </tbody>
              </TableShell>
              <Pagination meta={posts.meta} onPage={posts.setPage} />
            </>
          )}
        </section>
      )}

      {tab === 'circles' && (
        <section role="tabpanel">
          <div className="mb-4"><SearchBox value={circles.search} onChange={circles.setSearch} placeholder="Search circles, cities or hosts" /></div>
          {circles.error && <Alert variant="error">{circles.error}</Alert>}
          {!circles.items ? <Spinner /> : (
            <>
              <TableShell label="Travel circles">
                <thead><tr><th className={th}>Circle</th><th className={th}>Host</th><th className={th}>Date</th><th className={th}>Members</th><th className={th}>Status</th><th className={th}>Actions</th></tr></thead>
                <tbody>
                  {circles.items.map((c: AdminCircle) => (
                    <tr key={c.id}>
                      <td className={td}><p className="font-medium">{c.title}</p><p className="text-xs text-muted">{capitalize(c.interest)} · {c.city}</p>{c.openReports > 0 && <Badge tone="warning">{c.openReports} open reports</Badge>}</td>
                      <td className={`${td} text-xs`}><p>{c.hostName}</p><p className="text-muted">{c.hostEmail}</p></td>
                      <td className={`${td} whitespace-nowrap`}>{formatDateOnly(c.activityDate, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                      <td className={td}>{c.memberCount} / {c.maxMembers}</td>
                      <td className={td}><Badge tone={STATUS_TONE[c.status] ?? 'neutral'}>{capitalize(c.status)}</Badge></td>
                      <td className={td}>
                        {c.status === 'removed' ? (
                          <button type="button" className={smallBtn} onClick={() => setAction({ label: 'Restore', description: 'Makes the circle visible again (as open).', run: () => moderationApi.setCircleStatus(c.id, 'open') })}>Restore</button>
                        ) : (
                          <button type="button" className={`${smallBtn} text-red-600`} onClick={() => setAction({ label: 'Remove', danger: true, description: 'Removes the circle for everyone, including its members.', run: () => moderationApi.setCircleStatus(c.id, 'removed') })}>Remove</button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!circles.items.length && <tr><td className={`${td} text-muted`} colSpan={6}>No circles.</td></tr>}
                </tbody>
              </TableShell>
              <Pagination meta={circles.meta} onPage={circles.setPage} />
            </>
          )}
        </section>
      )}

      <Modal
        open={!!action}
        onClose={() => setAction(null)}
        title={`${action?.label ?? ''}?`}
        description={action?.description}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAction(null)} disabled={busy}>Cancel</Button>
            <Button onClick={confirm} loading={busy} className={action?.danger ? 'bg-red-600 hover:bg-red-700' : ''}>{action?.label}</Button>
          </>
        }
      >
        <p className="text-sm text-muted">This is recorded in the activity log.</p>
      </Modal>
    </div>
  );
}
