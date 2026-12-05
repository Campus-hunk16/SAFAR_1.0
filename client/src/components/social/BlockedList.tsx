import { useEffect, useState } from 'react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import { PersonChip } from './SocialBits';
import { useToast } from '../../hooks/useToast';
import { communityApi, type PublicPerson } from '../../services/socialService';
import { getErrorMessage } from '../../services/api';

/** People you've blocked, with unblock. Hidden when the list is empty. */
export default function BlockedList() {
  const toast = useToast();
  const [people, setPeople] = useState<PublicPerson[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    communityApi.blocks().then(setPeople).catch(() => setPeople([]));
  }, []);

  if (!people?.length) return null;

  async function unblock(p: PublicPerson) {
    setBusy(p.id);
    try {
      await communityApi.unblock(p.id);
      setPeople((list) => list?.filter((x) => x.id !== p.id) ?? null);
      toast.success(`${p.name} is unblocked`);
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card padding="sm">
      <h2 className="mb-2 text-sm font-semibold">Blocked travellers</h2>
      <ul className="space-y-2">
        {people.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2">
            <PersonChip person={p} />
            <Button size="sm" variant="secondary" loading={busy === p.id} onClick={() => unblock(p)}>Unblock</Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
