import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, MapPin, MessageCircle, MessagesSquare, PenSquare } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';
import Modal from '../../components/ui/Modal';
import EmptyState from '../../components/ui/EmptyState';
import { FilterSelect, Pagination, SearchBox } from '../../components/admin/AdminUi';
import CommunityTabs from '../../components/social/CommunityTabs';
import PostForm from '../../components/social/PostForm';
import BlockedList from '../../components/social/BlockedList';
import { PersonChip, SafetyNote } from '../../components/social/SocialBits';
import { useAdminList } from '../../hooks/useAdminList';
import { useToast } from '../../hooks/useToast';
import { communityApi } from '../../services/socialService';
import { INTERESTS, capitalize } from '../../constants/travel';
import { formatDate } from '../../utils/format';

export default function CommunityPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const list = useAdminList(communityApi.posts, 10);
  const [composing, setComposing] = useState(false);
  const filtering = !!list.search || !!list.filters.tag || list.filters.mine === 'true';

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Community</h1>
          <p className="mt-1 text-sm text-muted">Swap tips, ask questions and share stories with other solo travellers.</p>
        </div>
        <Button onClick={() => setComposing(true)}>
          <PenSquare className="h-4 w-4" aria-hidden /> New post
        </Button>
      </header>
      <CommunityTabs />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="min-w-0 space-y-4" aria-label="Posts">
          <div className="flex flex-wrap gap-2">
            <SearchBox value={list.search} onChange={list.setSearch} placeholder="Search posts" />
            <FilterSelect label="Tag" value={list.filters.tag ?? ''} onChange={(v) => list.setFilter('tag', v)} options={INTERESTS.map((t) => ({ value: t, label: capitalize(t) }))} />
            <FilterSelect label="Show" value={list.filters.mine ?? ''} onChange={(v) => list.setFilter('mine', v)} options={[{ value: 'true', label: 'My posts' }]} />
          </div>
          {list.error && <Alert variant="error">{list.error}</Alert>}
          {!list.items ? (
            <Spinner />
          ) : !list.items.length ? (
            <EmptyState
              icon={MessagesSquare}
              title={filtering ? 'No posts match' : 'No posts yet'}
              description={filtering ? 'Try another search or tag.' : 'Be the first to share a tip or ask a question.'}
              action={!filtering && <Button onClick={() => setComposing(true)}>Write a post</Button>}
            />
          ) : (
            <>
              <ul className="space-y-3">
                {list.items.map((p) => (
                  <li key={p.id}>
                    <Card padding="sm" className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <PersonChip person={p.author} suffix={`· ${formatDate(p.createdAt)}`} />
                        {p.status === 'hidden' && <Badge tone="warning">Hidden by moderators</Badge>}
                      </div>
                      <Link to={`/community/posts/${p.id}`} className="block">
                        <h2 className="font-semibold hover:text-primary">{p.title}</h2>
                        <p className="mt-1 line-clamp-3 text-sm text-ink/80 whitespace-pre-line">{p.content}</p>
                      </Link>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {p.destination && (
                          <Link to={`/destinations/${p.destination.slug}`} className="inline-flex items-center gap-1 text-primary-700 hover:underline">
                            <MapPin className="h-3.5 w-3.5" aria-hidden /> {p.destination.name}
                          </Link>
                        )}
                        {p.tags.map((t) => (
                          <button key={t} type="button" onClick={() => list.setFilter('tag', t)} className="rounded-full bg-lavender px-2 py-0.5 text-muted hover:text-primary">
                            #{t}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-4 pt-1 text-sm text-muted">
                        <span className="inline-flex items-center gap-1">
                          <Heart className={`h-4 w-4 ${p.likedByMe ? 'fill-red-500 text-red-500' : ''}`} aria-hidden /> {p.likeCount}
                          <span className="sr-only">likes</span>
                        </span>
                        <Link to={`/community/posts/${p.id}`} className="inline-flex items-center gap-1 hover:text-primary">
                          <MessageCircle className="h-4 w-4" aria-hidden /> {p.commentCount}
                          <span className="sr-only">comments</span>
                        </Link>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
              <Pagination meta={list.meta} onPage={list.setPage} />
            </>
          )}
        </section>
        <div className="space-y-4 lg:order-last">
          <SafetyNote variant="community" />
          <BlockedList />
        </div>
      </div>

      <Modal open={composing} onClose={() => setComposing(false)} title="New post">
        {composing && (
          <PostForm
            submitLabel="Publish"
            onCancel={() => setComposing(false)}
            onSubmit={async (v) => {
              const created = await communityApi.create(v);
              toast.success('Posted to the community');
              setComposing(false);
              navigate(`/community/posts/${created.id}`);
            }}
          />
        )}
      </Modal>
    </div>
  );
}
