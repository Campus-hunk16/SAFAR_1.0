import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Lock, MapPin, Pencil, Plane, Trash2 } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import ButtonLink from '../../components/ui/ButtonLink';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import FullPageLoader from '../../components/ui/FullPageLoader';
import { useToast } from '../../hooks/useToast';
import { journalApi, MOOD_EMOJI, type JournalEntry } from '../../services/socialService';
import { getErrorMessage } from '../../services/api';
import { capitalize } from '../../constants/travel';
import { formatDateOnly } from '../../utils/format';

export default function JournalEntryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [entry, setEntry] = useState<JournalEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    journalApi.get(id!).then(setEntry).catch((e) => setError(getErrorMessage(e)));
  }, [id]);

  async function remove() {
    setDeleting(true);
    try {
      await journalApi.remove(id!);
      toast.success('Entry deleted');
      navigate('/journal', { replace: true });
    } catch (e) {
      toast.error(getErrorMessage(e));
      setDeleting(false);
    }
  }

  if (error) return <Alert variant="error">{error}</Alert>;
  if (!entry) return <FullPageLoader label="Opening entry" />;

  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <Link to="/journal" className="inline-flex items-center gap-1 text-sm text-muted hover:text-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Journal
      </Link>
      <header className="space-y-2">
        <p className="text-sm text-muted">
          {formatDateOnly(entry.entryDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          {entry.mood && <span className="ml-2">· {MOOD_EMOJI[entry.mood]} {capitalize(entry.mood)}</span>}
        </p>
        <h1 className="text-2xl font-bold sm:text-3xl">{entry.title}</h1>
        <div className="flex flex-wrap gap-3 text-sm">
          {entry.destinationName && (
            <span className="inline-flex items-center gap-1 text-primary-700"><MapPin className="h-4 w-4" aria-hidden /> {entry.destinationName}</span>
          )}
          {entry.tripId && (
            <Link to={`/trips/${entry.tripId}`} className="inline-flex items-center gap-1 text-primary hover:underline">
              <Plane className="h-4 w-4" aria-hidden /> {entry.tripTitle || 'Linked trip'}
            </Link>
          )}
          <span className="inline-flex items-center gap-1 text-muted"><Lock className="h-3.5 w-3.5" aria-hidden /> Private</span>
        </div>
      </header>

      <Card>
        <p className="leading-relaxed whitespace-pre-wrap">{entry.content}</p>
      </Card>

      {entry.images.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {entry.images.map((src) => (
            <li key={src}>
              <a href={src} target="_blank" rel="noreferrer noopener">
                <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-[4/3] w-full rounded-xl object-cover" />
              </a>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <ButtonLink to={`/journal/${entry.id}/edit`} variant="secondary"><Pencil className="h-4 w-4" aria-hidden /> Edit</ButtonLink>
        <Button variant="ghost" className="text-red-600" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" aria-hidden /> Delete</Button>
      </div>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Delete this entry?"
        description="It will be gone for good, including its photo links."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)} disabled={deleting}>Cancel</Button>
            <Button onClick={remove} loading={deleting} className="bg-red-600 hover:bg-red-700">Delete</Button>
          </>
        }
      >
        <p className="text-sm">{entry.title}</p>
      </Modal>
    </article>
  );
}
