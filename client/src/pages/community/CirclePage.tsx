import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Flag, Lock, MapPin, Pencil, UserMinus, Users } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import ButtonLink from '../../components/ui/ButtonLink';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import FullPageLoader from '../../components/ui/FullPageLoader';
import { CIRCLE_STATUS } from '../../components/social/CircleCard';
import { PersonChip, ReportDialog, SafetyNote } from '../../components/social/SocialBits';
import { useToast } from '../../hooks/useToast';
import { circlesApi, type CircleDetail, type PublicPerson } from '../../services/socialService';
import { getErrorMessage } from '../../services/api';
import { capitalize } from '../../constants/travel';
import { formatDateOnly } from '../../utils/format';

type Pending =
  | { kind: 'join' }
  | { kind: 'leave' }
  | { kind: 'status'; status: 'open' | 'closed' | 'cancelled' }
  | { kind: 'remove'; member: PublicPerson };

export default function CirclePage() {
  const { id } = useParams();
  const toast = useToast();
  const [circle, setCircle] = useState<CircleDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<{ type: 'circle' | 'user'; id: string } | null>(null);

  const load = useCallback(() => {
    circlesApi.get(id!).then(setCircle).catch((e) => setError(getErrorMessage(e)));
  }, [id]);
  useEffect(load, [load]);

  if (error) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link to="/community/circles" className="inline-flex items-center gap-1 text-sm text-muted hover:text-primary"><ArrowLeft className="h-4 w-4" aria-hidden /> Travel circles</Link>
        <Alert variant="error">{error === 'Circle not found' ? "This circle isn't available." : error}</Alert>
      </div>
    );
  }
  if (!circle) return <FullPageLoader label="Opening circle" />;

  const isHost = circle.myRole === 'host';
  const active = circle.status === 'open' || circle.status === 'closed';
  const canJoin = !circle.isMember && circle.status === 'open' && circle.spotsLeft > 0;

  async function run() {
    if (!pending || !circle) return;
    setBusy(true);
    try {
      if (pending.kind === 'join') {
        setCircle(await circlesApi.join(circle.id));
        toast.success("You're in! The meeting point is now visible.");
      } else if (pending.kind === 'leave') {
        await circlesApi.leave(circle.id);
        toast.success('You left the circle');
        load();
      } else if (pending.kind === 'status') {
        setCircle(await circlesApi.setStatus(circle.id, pending.status));
        toast.success(pending.status === 'cancelled' ? 'Circle cancelled' : pending.status === 'closed' ? 'Closed to new members' : 'Open to new members again');
      } else {
        setCircle(await circlesApi.removeMember(circle.id, pending.member.id));
        toast.success(`${pending.member.name} was removed`);
      }
      setPending(null);
    } catch (e) {
      toast.error(getErrorMessage(e));
      setPending(null);
      load();
    } finally {
      setBusy(false);
    }
  }

  const confirmText: Record<Pending['kind'], { title: string; body: string; action: string; danger?: boolean }> = {
    join: { title: `Join "${circle.title}"?`, body: 'You’ll see the meeting point and who else is going. Meet in public, keep your own transport, and you can leave any time.', action: 'Join circle' },
    leave: { title: 'Leave this circle?', body: 'Your spot opens up for someone else.', action: 'Leave', danger: true },
    status: {
      title: pending?.kind === 'status' && pending.status === 'cancelled' ? 'Cancel this circle?' : pending?.kind === 'status' && pending.status === 'closed' ? 'Stop new people joining?' : 'Reopen to new members?',
      body: pending?.kind === 'status' && pending.status === 'cancelled' ? 'Members will see it as cancelled. This can’t be undone.' : 'You can change this again later.',
      action: 'Confirm',
      danger: pending?.kind === 'status' && pending.status === 'cancelled',
    },
    remove: { title: `Remove ${pending?.kind === 'remove' ? pending.member.name : ''}?`, body: 'They lose access to the meeting point and member list. They can rejoin while the circle is open unless you close it.', action: 'Remove', danger: true },
  };
  const c = pending ? confirmText[pending.kind] : null;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link to="/community/circles" className="inline-flex items-center gap-1 text-sm text-muted hover:text-primary"><ArrowLeft className="h-4 w-4" aria-hidden /> Travel circles</Link>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 space-y-5">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="primary">{capitalize(circle.interest)}</Badge>
              <Badge tone={CIRCLE_STATUS[circle.status].tone}>{CIRCLE_STATUS[circle.status].label}</Badge>
              {circle.myRole && <Badge tone="neutral">{isHost ? 'You host this' : 'You joined'}</Badge>}
            </div>
            <h1 className="text-2xl font-bold">{circle.title}</h1>
            <p className="leading-relaxed whitespace-pre-wrap">{circle.description}</p>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 text-muted" aria-hidden /><div><dt className="text-muted">Date</dt><dd className="font-medium">{formatDateOnly(circle.activityDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</dd></div></div>
              <div className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 text-muted" aria-hidden /><div><dt className="text-muted">Where</dt><dd className="font-medium">{circle.city}{circle.destination && circle.destination.name.toLowerCase() !== circle.city.toLowerCase() && <> ·<Link to={`/destinations/${circle.destination.slug}`} className="text-primary hover:underline">{circle.destination.name}</Link></>}</dd></div></div>
              <div className="flex items-start gap-2"><Users className="mt-0.5 h-4 w-4 text-muted" aria-hidden /><div><dt className="text-muted">Group</dt><dd className="font-medium">{circle.memberCount} of {circle.maxMembers} people{circle.status === 'open' && ` · ${circle.spotsLeft} spot${circle.spotsLeft === 1 ? '' : 's'} left`}</dd></div></div>
              <div className="flex items-start gap-2"><Lock className="mt-0.5 h-4 w-4 text-muted" aria-hidden /><div><dt className="text-muted">Meeting point</dt><dd className="font-medium">{circle.meetingPoint ?? (circle.meetingPointHidden ? 'Shown to members after joining' : 'Not set yet — the host will add it')}</dd></div></div>
            </dl>

            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              {canJoin && <Button onClick={() => setPending({ kind: 'join' })}>Join circle</Button>}
              {!circle.isMember && circle.status === 'open' && circle.spotsLeft === 0 && <p className="text-sm text-muted">This circle is full.</p>}
              {circle.myRole === 'member' && active && <Button variant="secondary" onClick={() => setPending({ kind: 'leave' })}>Leave circle</Button>}
              {isHost && active && (
                <>
                  <ButtonLink to={`/community/circles/${circle.id}/edit`} variant="secondary"><Pencil className="h-4 w-4" aria-hidden /> Edit</ButtonLink>
                  {circle.status === 'open' ? (
                    <Button variant="secondary" onClick={() => setPending({ kind: 'status', status: 'closed' })}>Stop new joins</Button>
                  ) : (
                    <Button variant="secondary" onClick={() => setPending({ kind: 'status', status: 'open' })}>Reopen</Button>
                  )}
                  <Button variant="ghost" className="text-red-600" onClick={() => setPending({ kind: 'status', status: 'cancelled' })}>Cancel circle</Button>
                </>
              )}
              {!isHost && (
                <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setReport({ type: 'circle', id: circle.id })}><Flag className="h-4 w-4" aria-hidden /> Report circle</Button>
              )}
            </div>
          </Card>

          <Card>
            <h2 className="mb-3 font-semibold">Who's going</h2>
            <div className="mb-3"><PersonChip person={circle.host} size="md" suffix="· host" /></div>
            {circle.members ? (
              <ul className="space-y-2">
                {circle.members.filter((m) => m.role !== 'host').map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2">
                    <PersonChip person={m} />
                    <div className="flex gap-1">
                      {isHost && active && (
                        <button type="button" onClick={() => setPending({ kind: 'remove', member: m })} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted hover:bg-red-50 hover:text-red-600">
                          <UserMinus className="h-3.5 w-3.5" aria-hidden /> Remove
                        </button>
                      )}
                      {!m.isMe && (
                        <button type="button" onClick={() => setReport({ type: 'user', id: m.id })} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted hover:bg-primary-50">
                          <Flag className="h-3.5 w-3.5" aria-hidden /> Report
                        </button>
                      )}
                    </div>
                  </li>
                ))}
                {circle.members.length <= 1 && <li className="text-sm text-muted">Nobody else has joined yet.</li>}
              </ul>
            ) : (
              <p className="flex items-center gap-1.5 text-sm text-muted"><Lock className="h-3.5 w-3.5" aria-hidden /> Join to see who else is going.</p>
            )}
            <p className="mt-4 text-xs text-muted">SAFAR doesn't share phone numbers or emails between members. The host sets the public meeting point above — meet there in person, and you never need to swap contact details.</p>
          </Card>
        </div>
        <div>
          <SafetyNote variant="circles" />
        </div>
      </div>

      <Modal
        open={!!pending}
        onClose={() => setPending(null)}
        title={c?.title ?? ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPending(null)} disabled={busy}>Back</Button>
            <Button onClick={run} loading={busy} className={c?.danger ? 'bg-red-600 hover:bg-red-700' : ''}>{c?.action}</Button>
          </>
        }
      >
        <p className="text-sm text-muted">{c?.body}</p>
      </Modal>
      <ReportDialog target={report} onClose={() => setReport(null)} />
    </div>
  );
}
