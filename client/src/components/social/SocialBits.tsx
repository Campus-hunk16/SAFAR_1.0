import { useEffect, useState, type FormEvent } from 'react';
import { Flag, ShieldCheck } from 'lucide-react';
import Avatar from '../Avatar';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Textarea from '../ui/Textarea';
import { useToast } from '../../hooks/useToast';
import { communityApi, REPORT_REASONS, type PublicPerson, type ReportTarget } from '../../services/socialService';
import { fetchDestinations } from '../../services/destinationService';
import { getErrorMessage } from '../../services/api';

/** Avatar + public name (first name and last initial). */
export function PersonChip({ person, suffix, size = 'sm' }: { person: PublicPerson; suffix?: string; size?: 'sm' | 'md' }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Avatar avatar={person.avatar} name={person.name} size={size} />
      <span className="truncate text-sm font-medium">
        {person.name}
        {person.isMe && <span className="ml-1 font-normal text-muted">(you)</span>}
        {suffix && <span className="ml-1 font-normal text-muted">{suffix}</span>}
      </span>
    </span>
  );
}

const LABELS: Record<ReportTarget, string> = { post: 'post', comment: 'comment', circle: 'circle', user: 'traveller' };

/** Lets a traveller flag content for the SAFAR team. One report per item per person. */
export function ReportDialog({ target, onClose }: { target: { type: ReportTarget; id: string } | null; onClose: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState<string>('');
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (target) {
      setReason('');
      setDetails('');
      setError(null);
    }
  }, [target]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    if (!reason) {
      setError('Choose a reason');
      return;
    }
    setSending(true);
    try {
      await communityApi.report({ contentType: target.type, contentId: target.id, reason, details: details.trim() || null });
      toast.success('Thanks — the SAFAR team will review this.');
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal open={!!target} onClose={onClose} title={`Report this ${target ? LABELS[target.type] : ''}`} description="Reports are private. The person isn't told who reported them.">
      <form onSubmit={submit} className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">What's wrong?</legend>
          <div className="space-y-1.5">
            {REPORT_REASONS.map((r) => (
              <label key={r.value} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-primary-50">
                <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => { setReason(r.value); setError(null); }} className="accent-primary" />
                {r.label}
              </label>
            ))}
          </div>
          {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
        </fieldset>
        <Textarea label="Anything else? (optional)" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} />
        <p className="text-xs text-muted">If you feel unsafe right now, call 112 (India emergency number).</p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={sending}><Flag className="h-4 w-4" aria-hidden /> Send report</Button>
        </div>
      </form>
    </Modal>
  );
}

export function SafetyNote({ variant }: { variant: 'community' | 'circles' }) {
  const points =
    variant === 'community'
      ? [
          'Share travel experiences, tips and questions — this is not a dating space.',
          'Never post your phone number, hotel, room number or live location.',
          'Be kind. Report anything that feels off; block anyone you don’t want to hear from.',
        ]
      : [
          'Meet only in busy public places, in daylight where possible.',
          'SAFAR never asks you to share contact details — you don’t have to.',
          'Tell a friend where you’re going, keep your own transport, and leave if anything feels wrong.',
          'Emergency: call 112. Report unsafe circles to the SAFAR team.',
        ];
  return (
    <aside className="rounded-card border border-primary-100 bg-primary-50/60 p-4 text-sm">
      <p className="mb-2 flex items-center gap-2 font-semibold text-primary-700">
        <ShieldCheck className="h-4 w-4" aria-hidden /> {variant === 'community' ? 'Community guidelines' : 'Meeting safely'}
      </p>
      <ul className="list-disc space-y-1 pl-5 text-ink/80">
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </aside>
  );
}

/** Published destinations as select options (the catalogue is small). */
export function useDestinationOptions() {
  const [options, setOptions] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    fetchDestinations({ limit: 50, sort: 'name' })
      .then((r) => setOptions(r.items.map((d) => ({ value: d.id, label: d.name })).sort((a, b) => a.label.localeCompare(b.label))))
      .catch(() => setOptions([]));
  }, []);
  return options;
}
