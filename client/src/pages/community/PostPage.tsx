import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, Flag, Heart, MapPin, Pencil, Trash2 } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import Textarea from '../../components/ui/Textarea';
import FullPageLoader from '../../components/ui/FullPageLoader';
import PostForm from '../../components/social/PostForm';
import { PersonChip, ReportDialog } from '../../components/social/SocialBits';
import { useToast } from '../../hooks/useToast';
import { communityApi, type Comment, type PostDetail, type ReportTarget } from '../../services/socialService';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { formatDate } from '../../utils/format';

const iconBtn = 'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted hover:bg-primary-50 hover:text-ink';

export default function PostPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [post, setPost] = useState<PostDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<{ kind: 'post' } | { kind: 'comment'; comment: Comment } | { kind: 'block' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<{ type: ReportTarget; id: string } | null>(null);
  const [comment, setComment] = useState('');
  const [commentError, setCommentError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const [editingComment, setEditingComment] = useState<{ id: string; text: string } | null>(null);

  useEffect(() => {
    communityApi.post(id!).then(setPost).catch((e) => setError(getErrorMessage(e)));
  }, [id]);

  if (error) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link to="/community" className="inline-flex items-center gap-1 text-sm text-muted hover:text-primary"><ArrowLeft className="h-4 w-4" aria-hidden /> Community</Link>
        <Alert variant="error">{error === 'Post not found' ? "This post isn't available. It may have been deleted." : error}</Alert>
      </div>
    );
  }
  if (!post) return <FullPageLoader label="Opening post" />;
  const mine = post.author.isMe;

  async function toggleLike() {
    if (!post) return;
    const liked = !post.likedByMe;
    setPost({ ...post, likedByMe: liked, likeCount: post.likeCount + (liked ? 1 : -1) });
    try {
      const r = await communityApi.like(post.id, liked);
      setPost((p) => (p ? { ...p, likedByMe: r.liked, likeCount: r.likeCount } : p));
    } catch (e) {
      setPost((p) => (p ? { ...p, likedByMe: !liked, likeCount: p.likeCount + (liked ? -1 : 1) } : p));
      toast.error(getErrorMessage(e));
    }
  }

  async function sendComment(e: FormEvent) {
    e.preventDefault();
    if (!comment.trim()) {
      setCommentError('Write something first');
      return;
    }
    setSending(true);
    try {
      setPost(await communityApi.comment(post!.id, comment.trim()));
      setComment('');
    } catch (err) {
      const fe = getFieldErrors(err);
      if (fe.content) setCommentError(fe.content);
      else toast.error(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  }

  async function saveComment() {
    if (!editingComment || !editingComment.text.trim()) return;
    try {
      setPost(await communityApi.updateComment(editingComment.id, editingComment.text.trim()));
      setEditingComment(null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function runConfirm() {
    if (!confirm || !post) return;
    setBusy(true);
    try {
      if (confirm.kind === 'post') {
        await communityApi.remove(post.id);
        toast.success('Post deleted');
        navigate('/community', { replace: true });
        return;
      }
      if (confirm.kind === 'comment') {
        await communityApi.removeComment(confirm.comment.id);
        setPost({ ...post, comments: post.comments.filter((c) => c.id !== confirm.comment.id), commentCount: post.commentCount - 1 });
        toast.success('Comment deleted');
      }
      if (confirm.kind === 'block') {
        await communityApi.block(post.author.id);
        toast.success(`${post.author.name} is blocked. You won't see each other's posts, comments or circles.`);
        navigate('/community', { replace: true });
        return;
      }
      setConfirm(null);
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to="/community" className="inline-flex items-center gap-1 text-sm text-muted hover:text-primary"><ArrowLeft className="h-4 w-4" aria-hidden /> Community</Link>

      <Card className="space-y-3">
        {post.status === 'hidden' && <Alert variant="warning">A moderator has hidden this post. Only you can still see it.</Alert>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PersonChip person={post.author} size="md" suffix={`· ${formatDate(post.createdAt)}`} />
          <div className="flex flex-wrap gap-1">
            {mine ? (
              <>
                {post.status === 'published' && <button type="button" className={iconBtn} onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" aria-hidden /> Edit</button>}
                <button type="button" className={`${iconBtn} hover:text-red-600`} onClick={() => setConfirm({ kind: 'post' })}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete</button>
              </>
            ) : (
              <>
                <button type="button" className={iconBtn} onClick={() => setReport({ type: 'post', id: post.id })}><Flag className="h-3.5 w-3.5" aria-hidden /> Report</button>
                <button type="button" className={iconBtn} onClick={() => setConfirm({ kind: 'block' })}><Ban className="h-3.5 w-3.5" aria-hidden /> Block {post.author.name}</button>
              </>
            )}
          </div>
        </div>
        <h1 className="text-xl font-bold sm:text-2xl">{post.title}</h1>
        <p className="leading-relaxed whitespace-pre-wrap">{post.content}</p>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {post.destination && (
            <Link to={`/destinations/${post.destination.slug}`} className="inline-flex items-center gap-1 text-primary-700 hover:underline">
              <MapPin className="h-3.5 w-3.5" aria-hidden /> {post.destination.name}
            </Link>
          )}
          {post.tags.map((t) => <Badge key={t} tone="neutral">#{t}</Badge>)}
        </div>
        <div className="border-t border-line pt-3">
          <Button variant="ghost" size="sm" onClick={toggleLike} disabled={post.status !== 'published'} aria-pressed={post.likedByMe}>
            <Heart className={`h-4 w-4 ${post.likedByMe ? 'fill-red-500 text-red-500' : ''}`} aria-hidden />
            {post.likedByMe ? 'Liked' : 'Like'} · {post.likeCount}
          </Button>
        </div>
      </Card>

      <section aria-labelledby="comments-h" className="space-y-3">
        <h2 id="comments-h" className="font-semibold">Comments ({post.comments.length})</h2>
        {post.comments.map((c) => (
          <Card key={c.id} padding="sm" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <PersonChip person={c.author} suffix={`· ${formatDate(c.createdAt)}`} />
              <div className="flex gap-1">
                {c.author.isMe ? (
                  <>
                    <button type="button" className={iconBtn} onClick={() => setEditingComment({ id: c.id, text: c.content })}><Pencil className="h-3.5 w-3.5" aria-hidden /> Edit</button>
                    <button type="button" className={`${iconBtn} hover:text-red-600`} onClick={() => setConfirm({ kind: 'comment', comment: c })}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete</button>
                  </>
                ) : (
                  <button type="button" className={iconBtn} onClick={() => setReport({ type: 'comment', id: c.id })}><Flag className="h-3.5 w-3.5" aria-hidden /> Report</button>
                )}
              </div>
            </div>
            {c.status === 'hidden' && <Badge tone="warning">Hidden by moderators</Badge>}
            {editingComment?.id === c.id ? (
              <div className="space-y-2">
                <Textarea label="Edit comment" rows={3} value={editingComment.text} onChange={(e) => setEditingComment({ id: c.id, text: e.target.value })} maxLength={2000} />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setEditingComment(null)}>Cancel</Button>
                  <Button size="sm" onClick={saveComment}>Save</Button>
                </div>
              </div>
            ) : (
              <p className="text-sm whitespace-pre-wrap">{c.content}</p>
            )}
          </Card>
        ))}
        {post.status === 'published' && (
          <form onSubmit={sendComment} noValidate className="space-y-2">
            <Textarea label="Add a comment" rows={3} value={comment} onChange={(e) => { setComment(e.target.value); setCommentError(undefined); }} error={commentError} maxLength={2000} />
            <div className="flex justify-end">
              <Button type="submit" size="sm" loading={sending}>Comment</Button>
            </div>
          </form>
        )}
      </section>

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit post">
        {editing && (
          <PostForm
            initial={{ title: post.title, content: post.content, tags: post.tags, destinationId: post.destination?.id ?? null }}
            submitLabel="Save"
            onCancel={() => setEditing(false)}
            onSubmit={async (v) => {
              setPost(await communityApi.update(post.id, v));
              setEditing(false);
              toast.success('Post updated');
            }}
          />
        )}
      </Modal>

      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm?.kind === 'block' ? `Block ${post.author.name}?` : confirm?.kind === 'post' ? 'Delete this post?' : 'Delete this comment?'}
        description={
          confirm?.kind === 'block'
            ? "You won't see each other's posts, comments or travel circles, and you'll leave each other's circles. They aren't notified. You can unblock them later from the Community page."
            : confirm?.kind === 'post'
              ? 'This also removes its likes and comments. It cannot be undone.'
              : 'It cannot be undone.'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)} disabled={busy}>Cancel</Button>
            <Button onClick={runConfirm} loading={busy} className="bg-red-600 hover:bg-red-700">{confirm?.kind === 'block' ? 'Block' : 'Delete'}</Button>
          </>
        }
      >
        {confirm?.kind === 'comment' ? <p className="line-clamp-3 text-sm">{confirm.comment.content}</p> : <p className="text-sm">{post.title}</p>}
      </Modal>

      <ReportDialog target={report} onClose={() => setReport(null)} />
    </div>
  );
}
