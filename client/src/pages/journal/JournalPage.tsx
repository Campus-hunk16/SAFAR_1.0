import { Link } from 'react-router-dom';
import { BookHeart, Lock, MapPin, Plus } from 'lucide-react';
import Card from '../../components/ui/Card';
import ButtonLink from '../../components/ui/ButtonLink';
import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';
import EmptyState from '../../components/ui/EmptyState';
import { FilterSelect, Pagination, SearchBox } from '../../components/admin/AdminUi';
import { useAdminList } from '../../hooks/useAdminList';
import { journalApi, JOURNAL_MOODS, MOOD_EMOJI } from '../../services/socialService';
import { capitalize } from '../../constants/travel';
import { formatDateOnly } from '../../utils/format';

export default function JournalPage() {
  const list = useAdminList(journalApi.list, 12);
  const filtering = !!list.search || !!list.filters.mood;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Travel journal</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <Lock className="h-3.5 w-3.5" aria-hidden /> Private — only you can see your journal.
          </p>
        </div>
        <ButtonLink to="/journal/new">
          <Plus className="h-4 w-4" aria-hidden /> New entry
        </ButtonLink>
      </header>

      <div className="flex flex-wrap gap-2">
        <SearchBox value={list.search} onChange={list.setSearch} placeholder="Search your journal" />
        <FilterSelect
          label="Mood"
          value={list.filters.mood ?? ''}
          onChange={(v) => list.setFilter('mood', v)}
          options={JOURNAL_MOODS.map((m) => ({ value: m, label: `${MOOD_EMOJI[m]} ${capitalize(m)}` }))}
        />
      </div>

      {list.error && <Alert variant="error">{list.error}</Alert>}
      {!list.items ? (
        <Spinner />
      ) : !list.items.length ? (
        <EmptyState
          icon={BookHeart}
          title={filtering ? 'No entries match' : 'Your journal is empty'}
          description={filtering ? 'Try a different search or mood.' : 'Capture a moment from the road — a view, a conversation, a feeling.'}
          action={!filtering && <ButtonLink to="/journal/new">Write your first entry</ButtonLink>}
        />
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.items.map((e) => (
              <li key={e.id}>
                <Link to={`/journal/${e.id}`} className="block h-full">
                  <Card padding="none" interactive className="flex h-full flex-col overflow-hidden">
                    {e.images[0] && <img src={e.images[0]} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-36 w-full object-cover" />}
                    <div className="flex flex-1 flex-col p-4">
                      <p className="text-xs text-muted">
                        {formatDateOnly(e.entryDate, { day: 'numeric', month: 'short', year: 'numeric' })}
                        {e.mood && <span className="ml-2" title={capitalize(e.mood)}>{MOOD_EMOJI[e.mood]} {capitalize(e.mood)}</span>}
                      </p>
                      <h2 className="mt-1 line-clamp-2 font-semibold">{e.title}</h2>
                      <p className="mt-1 line-clamp-3 flex-1 text-sm text-muted">{e.content}</p>
                      {e.destinationName && (
                        <p className="mt-3 flex items-center gap-1 text-xs text-primary-700">
                          <MapPin className="h-3.5 w-3.5" aria-hidden /> {e.destinationName}
                        </p>
                      )}
                    </div>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination meta={list.meta} onPage={list.setPage} />
        </>
      )}
    </div>
  );
}
