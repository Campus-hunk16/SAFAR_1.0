import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { HeartHandshake, MessageSquarePlus, PanelLeft, RefreshCw, Send, Trash2, X } from 'lucide-react';
import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import Modal from '../components/ui/Modal';
import MessageText from '../components/shivi/MessageText';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';
import {
  MAX_MESSAGE_LENGTH,
  deleteSession,
  fetchMessages,
  fetchSessions,
  sendChat,
  type ChatMessage,
  type ChatSession,
} from '../services/chatService';
import { fetchTrips } from '../services/tripService';
import { firstName } from '../utils/format';
import type { TripSummary } from '../types/trip';

const GENERAL_SUGGESTIONS = [
  'Suggest a calm weekend trip for a first-time solo traveller',
  "I'm a bit nervous about travelling alone. Any tips?",
  'What are easy ways to meet people while travelling solo?',
  'How do I keep my budget under control on a trip?',
];
const TRIP_SUGGESTIONS = [
  'Is my budget realistic for this trip?',
  'What should I definitely not miss?',
  'Give me a lighter plan for a low-energy day',
  'What should I double-check before I leave?',
];

function relativeTime(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function ShiviPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const activeId = params.get('c');

  const [sessions, setSessions] = useState<ChatSession[] | null>(null);
  const [trips, setTrips] = useState<TripSummary[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [tripId, setTripId] = useState<string | null>(params.get('trip'));
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<{ text: string; error: string } | null>(null);
  const [showList, setShowList] = useState(false);
  const [toDelete, setToDelete] = useState<ChatSession | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetchSessions().then(setSessions).catch(() => setSessions([]));
    fetchTrips({ limit: 50, sort: 'newest' })
      .then(({ items }) => setTrips(items))
      .catch(() => {
        /* trip picker is optional */
      });
  }, []);

  // Load the selected conversation.
  const loadThread = useCallback((id: string) => {
    setLoadingThread(true);
    setThreadError(null);
    setFailed(null);
    fetchMessages(id)
      .then(({ session, messages }) => {
        setMessages(messages);
        setTripId(session.tripId);
      })
      .catch((err) => setThreadError(getErrorMessage(err)))
      .finally(() => setLoadingThread(false));
  }, []);

  // Set when the first message creates a conversation: we already hold its messages.
  const skipNextLoad = useRef<string | null>(null);

  useEffect(() => {
    if (activeId && skipNextLoad.current === activeId) {
      skipNextLoad.current = null;
      return;
    }
    if (activeId) loadThread(activeId);
    else {
      setMessages([]);
      setFailed(null);
      setThreadError(null);
    }
  }, [activeId, loadThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending, failed]);

  const activeSession = sessions?.find((s) => s.id === activeId) ?? null;
  const tripName = useMemo(() => trips.find((t) => t.id === tripId)?.destinationName ?? activeSession?.tripName ?? null, [trips, tripId, activeSession]);

  function openConversation(id: string | null) {
    setShowList(false);
    setDraft('');
    setParams(id ? { c: id } : {});
    if (!id) setTripId(null);
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || sending) return;
    setSending(true);
    setFailed(null);
    setDraft('');
    const tempId = `pending-${Date.now()}`;
    setMessages((m) => [...m, { id: tempId, role: 'user', content: message, createdAt: new Date().toISOString() }]);
    try {
      const sessionTrip = activeSession?.tripId ?? null;
      const res = await sendChat({
        sessionId: activeId ?? undefined,
        message,
        // Send the trip on the first message, or when the traveller changed it.
        ...(activeId ? (tripId !== sessionTrip ? { tripId } : {}) : { tripId }),
      });
      setMessages((m) => [...m.filter((x) => x.id !== tempId), res.userMessage, res.reply]);
      setSessions((list) => [res.session, ...(list ?? []).filter((s) => s.id !== res.session.id)]);
      if (!activeId) {
        skipNextLoad.current = res.session.id;
        setParams({ c: res.session.id }, { replace: true });
      }
    } catch (err) {
      setMessages((m) => m.filter((x) => x.id !== tempId));
      setFailed({ text: message, error: getErrorMessage(err) });
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(draft);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(draft);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    try {
      await deleteSession(toDelete.id);
      setSessions((list) => (list ?? []).filter((s) => s.id !== toDelete.id));
      if (toDelete.id === activeId) setParams({}, { replace: true });
      toast.success('Conversation deleted');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setToDelete(null);
    }
  }

  const isEmpty = !activeId && messages.length === 0 && !sending && !failed;
  const suggestions = tripId ? TRIP_SUGGESTIONS : GENERAL_SUGGESTIONS;

  const sessionList = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 p-3">
        <Button size="sm" className="flex-1" onClick={() => openConversation(null)}>
          <MessageSquarePlus className="h-4 w-4" aria-hidden /> New conversation
        </Button>
        <button type="button" onClick={() => setShowList(false)} className="rounded-lg p-2 text-muted hover:bg-primary-50 lg:hidden" aria-label="Close conversations">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <nav aria-label="Conversations" className="flex-1 overflow-y-auto px-2 pb-3">
        {sessions === null ? (
          <p className="px-2 py-4 text-sm text-muted">Loading…</p>
        ) : sessions.length === 0 ? (
          <p className="px-2 py-4 text-sm text-muted">Your conversations with Shivi will appear here.</p>
        ) : (
          <ul className="space-y-1">
            {sessions.map((s) => (
              <li key={s.id} className="group relative">
                <button
                  type="button"
                  onClick={() => openConversation(s.id)}
                  aria-current={s.id === activeId ? 'true' : undefined}
                  className={`w-full rounded-xl px-3 py-2.5 pr-9 text-left transition-colors ${s.id === activeId ? 'bg-primary-100' : 'hover:bg-primary-50'}`}
                >
                  <p className="truncate text-sm font-medium">{s.title}</p>
                  <p className="mt-0.5 truncate text-xs text-muted">
                    {s.tripName ? `${s.tripName} · ` : ''}
                    {relativeTime(s.updatedAt)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setToDelete(s)}
                  className="absolute top-2 right-1.5 rounded-lg p-1.5 text-muted hover:bg-white hover:text-red-600 focus:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
                  aria-label={`Delete conversation “${s.title}”`}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </nav>
    </div>
  );

  return (
    <div className="-my-2 grid h-[calc(100dvh-8.5rem)] min-h-[32rem] gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
      {/* Conversations: sidebar on desktop, slide-over on mobile */}
      <aside className="hidden overflow-hidden rounded-card border border-line bg-white shadow-soft lg:block">{sessionList}</aside>
      {showList && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Conversations">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setShowList(false)} />
          <div className="animate-fade-up absolute inset-y-0 left-0 w-80 max-w-[85%] bg-white shadow-lift">{sessionList}</div>
        </div>
      )}

      <section className="flex min-h-0 flex-col overflow-hidden rounded-card border border-line bg-white shadow-soft" aria-label="Chat with Shivi">
        {/* Header */}
        <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <button type="button" onClick={() => setShowList(true)} className="rounded-lg p-2 text-muted hover:bg-primary-50 lg:hidden" aria-label="Show conversations">
            <PanelLeft className="h-5 w-5" aria-hidden />
          </button>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white">
            <HeartHandshake className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold">{activeSession?.title ?? 'Shivi'}</h1>
            <p className="text-xs text-muted">Your AI travel companion · answers are guidance, not live information</p>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted">
            <span className="hidden sm:inline">About</span>
            <select
              value={tripId ?? ''}
              onChange={(e) => setTripId(e.target.value || null)}
              aria-label="Trip this conversation is about"
              className="h-9 max-w-[11rem] rounded-lg border border-line bg-white px-2 text-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="">No specific trip</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title || t.destinationName}
                </option>
              ))}
            </select>
          </label>
        </header>

        {/* Thread */}
        <div className="flex-1 overflow-y-auto px-4 py-5" aria-live="polite">
          {threadError ? (
            <div className="space-y-3">
              <Alert variant="error">{threadError}</Alert>
              {activeId && (
                <Button variant="secondary" onClick={() => loadThread(activeId)}>
                  <RefreshCw className="h-4 w-4" aria-hidden /> Try again
                </Button>
              )}
            </div>
          ) : loadingThread ? (
            <p className="text-sm text-muted">Loading conversation…</p>
          ) : isEmpty ? (
            <div className="mx-auto flex max-w-lg flex-col items-center py-6 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-100 text-primary">
                <HeartHandshake className="h-7 w-7" aria-hidden />
              </span>
              <h2 className="mt-4 text-xl font-semibold">Hi {user ? firstName(user.fullName) : 'there'}, I’m Shivi</h2>
              <p className="mt-1 text-sm text-muted">
                {tripName
                  ? `Ask me anything about your ${tripName} trip — plans, budget, packing or nerves.`
                  : 'Ask me about destinations, plans, budgets, packing, or travelling alone with confidence.'}
              </p>
              <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void send(s)}
                    className="rounded-xl border border-line px-3 py-2.5 text-left text-sm transition-colors hover:border-primary-200 hover:bg-primary-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ol className="mx-auto max-w-3xl space-y-4">
              {messages.map((m) => (
                <li key={m.id} className={`flex gap-2.5 ${m.role === 'user' ? 'justify-end' : ''}`}>
                  {m.role === 'model' && (
                    <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-white" aria-hidden>
                      <HeartHandshake className="h-4 w-4" />
                    </span>
                  )}
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      m.role === 'user' ? 'rounded-br-md bg-primary text-white' : 'rounded-bl-md border border-line bg-lavender text-ink'
                    }`}
                  >
                    <span className="sr-only">{m.role === 'user' ? 'You said:' : 'Shivi said:'}</span>
                    {m.role === 'user' ? <p className="whitespace-pre-wrap">{m.content}</p> : <MessageText text={m.content} />}
                  </div>
                </li>
              ))}
              {sending && (
                <li className="flex gap-2.5" aria-label="Shivi is typing">
                  <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-white" aria-hidden>
                    <HeartHandshake className="h-4 w-4" />
                  </span>
                  <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-line bg-lavender px-4 py-3">
                    {[0, 150, 300].map((d) => (
                      <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-primary/60" style={{ animationDelay: `${d}ms` }} />
                    ))}
                  </div>
                </li>
              )}
              {failed && (
                <li className="flex flex-col items-end gap-2">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
                    <p className="whitespace-pre-wrap">{failed.text}</p>
                  </div>
                  <p className="text-xs text-red-600">Not sent — {failed.error}</p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => void send(failed.text)}>
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Retry
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setDraft(failed.text);
                        setFailed(null);
                        inputRef.current?.focus();
                      }}
                    >
                      Edit
                    </Button>
                  </div>
                </li>
              )}
              <div ref={bottomRef} />
            </ol>
          )}
        </div>

        {/* Composer */}
        <form onSubmit={onSubmit} className="border-t border-line p-3">
          <div className="flex items-end gap-2 rounded-2xl border border-line bg-white p-2 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary-100">
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, MAX_MESSAGE_LENGTH))}
              onKeyDown={onKeyDown}
              rows={1}
              placeholder={tripName ? `Ask Shivi about ${tripName}…` : 'Message Shivi…'}
              aria-label="Message Shivi"
              className="max-h-40 min-h-[2.5rem] flex-1 resize-none bg-transparent px-2 py-2 text-sm focus:outline-none"
              style={{ height: `${Math.min(160, 40 + Math.max(0, draft.split('\n').length - 1) * 20)}px` }}
            />
            <Button type="submit" size="sm" disabled={!draft.trim() || sending} aria-label="Send message" className="h-10 w-10 shrink-0 !px-0">
              <Send className="h-4 w-4" aria-hidden />
            </Button>
          </div>
          <p className="mt-1.5 flex justify-between px-1 text-[11px] text-muted">
            <span>Enter to send · Shift + Enter for a new line</span>
            {draft.length > MAX_MESSAGE_LENGTH * 0.8 && (
              <span>
                {draft.length}/{MAX_MESSAGE_LENGTH}
              </span>
            )}
          </p>
        </form>
      </section>

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Delete this conversation?"
        description={toDelete?.title}
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)}>
              Keep it
            </Button>
            <Button className="bg-red-600 hover:bg-red-700" onClick={confirmDelete}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">All messages in it will be permanently removed.</p>
      </Modal>
    </div>
  );
}
