import { useEffect, useState } from 'react';
import { Plus, UsersRound } from 'lucide-react';
import ButtonLink from '../../components/ui/ButtonLink';
import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';
import EmptyState from '../../components/ui/EmptyState';
import { FilterSelect, Pagination, SearchBox } from '../../components/admin/AdminUi';
import CommunityTabs from '../../components/social/CommunityTabs';
import CircleCard from '../../components/social/CircleCard';
import { SafetyNote } from '../../components/social/SocialBits';
import { useAdminList } from '../../hooks/useAdminList';
import { circlesApi, type Circle } from '../../services/socialService';
import { INTERESTS, capitalize } from '../../constants/travel';

export default function CirclesPage() {
  const list = useAdminList(circlesApi.list, 12);
  const [mine, setMine] = useState<Circle[] | null>(null);

  useEffect(() => {
    circlesApi.mine().then(setMine).catch(() => setMine([]));
  }, []);

  const upcomingMine = mine?.filter((c) => c.status === 'open' || c.status === 'closed') ?? [];
  const filtering = !!list.search || !!list.filters.interest;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Community</h1>
          <p className="mt-1 text-sm text-muted">Small, one-day groups for a shared activity — a sunrise walk, a food trail, a museum morning.</p>
        </div>
        <ButtonLink to="/community/circles/new">
          <Plus className="h-4 w-4" aria-hidden /> Start a circle
        </ButtonLink>
      </header>
      <CommunityTabs />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-6">
          {upcomingMine.length > 0 && (
            <section aria-labelledby="my-circles">
              <h2 id="my-circles" className="mb-3 font-semibold">Your upcoming circles</h2>
              <ul className="grid gap-4 sm:grid-cols-2">
                {upcomingMine.map((c) => <li key={c.id}><CircleCard circle={c} /></li>)}
              </ul>
            </section>
          )}

          <section aria-labelledby="find-circles" className="space-y-3">
            <h2 id="find-circles" className="font-semibold">Find a circle</h2>
            <div className="flex flex-wrap gap-2">
              <SearchBox value={list.search} onChange={list.setSearch} placeholder="Search by city or activity" />
              <FilterSelect label="Interest" value={list.filters.interest ?? ''} onChange={(v) => list.setFilter('interest', v)} options={INTERESTS.map((t) => ({ value: t, label: capitalize(t) }))} />
            </div>
            {list.error && <Alert variant="error">{list.error}</Alert>}
            {!list.items ? (
              <Spinner />
            ) : !list.items.length ? (
              <EmptyState
                icon={UsersRound}
                title={filtering ? 'No circles match' : 'No upcoming circles yet'}
                description={filtering ? 'Try another city or interest — or start one yourself.' : 'Start one for something you’d enjoy doing with a few others.'}
                action={<ButtonLink to="/community/circles/new">Start a circle</ButtonLink>}
              />
            ) : (
              <>
                <ul className="grid gap-4 sm:grid-cols-2">
                  {list.items.map((c) => <li key={c.id}><CircleCard circle={c} /></li>)}
                </ul>
                <Pagination meta={list.meta} onPage={list.setPage} />
              </>
            )}
          </section>
        </div>
        <div className="space-y-4">
          <SafetyNote variant="circles" />
        </div>
      </div>
    </div>
  );
}
