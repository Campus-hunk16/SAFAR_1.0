import { api, type ApiSuccess } from './api';
import type { AvatarKey } from '../constants/avatars';
import type { PageMeta } from '../types/destination';

type Query = Record<string, string | number | boolean | undefined>;
const clean = (q: Query) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== ''));
async function page<T>(path: string, q: Query = {}) {
  const res = await api.get<ApiSuccess<T[]>>(path, { params: clean(q) });
  return { items: res.data.data, meta: res.data.meta as unknown as PageMeta & Record<string, unknown> };
}
const get = async <T>(path: string) => (await api.get<ApiSuccess<T>>(path)).data.data;
const post = async <T>(path: string, body?: unknown) => (await api.post<ApiSuccess<T>>(path, body)).data.data;
const put = async <T>(path: string, body: unknown) => (await api.put<ApiSuccess<T>>(path, body)).data.data;
const del = async <T>(path: string) => (await api.delete<ApiSuccess<T>>(path)).data.data;

/** How other travellers appear: first name + last initial and a built-in avatar. */
export interface PublicPerson {
  id: string;
  name: string;
  avatar: AvatarKey | null;
  isMe: boolean;
}
export interface DestinationRef {
  id: string;
  name: string;
  slug: string;
}

// ---------------------------------------------------------------- journal
export const JOURNAL_MOODS = ['happy', 'calm', 'excited', 'grateful', 'curious', 'reflective', 'tired', 'lonely'] as const;
export type JournalMood = (typeof JOURNAL_MOODS)[number];
export const MOOD_EMOJI: Record<JournalMood, string> = {
  happy: '😊', calm: '😌', excited: '🤩', grateful: '🙏', curious: '🧐', reflective: '💭', tired: '😴', lonely: '🫂',
};

export interface JournalEntry {
  id: string;
  title: string;
  content: string;
  entryDate: string;
  mood: JournalMood | null;
  tripId: string | null;
  tripTitle: string | null;
  destinationName: string | null;
  images: string[];
  createdAt: string;
  updatedAt: string;
}
export interface JournalInput {
  title: string;
  content: string;
  entryDate: string;
  mood: JournalMood | null;
  tripId: string | null;
  destinationName: string | null;
  images: string[];
}

export const journalApi = {
  list: (q: Query) => page<JournalEntry>('/journal', q),
  get: (id: string) => get<JournalEntry>(`/journal/${id}`),
  create: (body: JournalInput) => post<JournalEntry>('/journal', body),
  update: (id: string, body: Partial<JournalInput>) => put<JournalEntry>(`/journal/${id}`, body),
  remove: (id: string) => del(`/journal/${id}`),
};

// ---------------------------------------------------------------- community
export type ContentStatus = 'published' | 'hidden' | 'removed';
export interface Comment {
  id: string;
  content: string;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
  author: PublicPerson;
}
export interface Post {
  id: string;
  title: string;
  content: string;
  tags: string[];
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
  destination: DestinationRef | null;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  author: PublicPerson;
}
export interface PostDetail extends Post {
  comments: Comment[];
}
export interface PostInput {
  title: string;
  content: string;
  tags: string[];
  destinationId: string | null;
}
export const REPORT_REASONS = [
  { value: 'spam', label: 'Spam or scam' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'inappropriate', label: 'Inappropriate or sexual content' },
  { value: 'unsafe', label: 'Unsafe or encourages risky meetups' },
  { value: 'misinformation', label: 'False or misleading travel info' },
  { value: 'other', label: 'Something else' },
] as const;
export type ReportTarget = 'post' | 'comment' | 'circle' | 'user';

export const communityApi = {
  posts: (q: Query) => page<Post>('/community/posts', q),
  post: (id: string) => get<PostDetail>(`/community/posts/${id}`),
  create: (body: PostInput) => post<PostDetail>('/community/posts', body),
  update: (id: string, body: Partial<PostInput>) => put<PostDetail>(`/community/posts/${id}`, body),
  remove: (id: string) => del(`/community/posts/${id}`),
  like: (id: string, liked: boolean) =>
    liked ? post<{ liked: boolean; likeCount: number }>(`/community/posts/${id}/like`) : del<{ liked: boolean; likeCount: number }>(`/community/posts/${id}/like`),
  comment: (postId: string, content: string) => post<PostDetail>(`/community/posts/${postId}/comments`, { content }),
  updateComment: (id: string, content: string) => put<PostDetail>(`/community/comments/${id}`, { content }),
  removeComment: (id: string) => del(`/community/comments/${id}`),
  report: (body: { contentType: ReportTarget; contentId: string; reason: string; details: string | null }) => post('/community/reports', body),
  blocks: () => get<(PublicPerson & { blockedAt: string })[]>('/community/blocks'),
  block: (userId: string) => post(`/community/blocks/${userId}`),
  unblock: (userId: string) => del(`/community/blocks/${userId}`),
};

// ---------------------------------------------------------------- circles
export type CircleStatus = 'open' | 'closed' | 'cancelled' | 'completed' | 'removed';
export interface Circle {
  id: string;
  title: string;
  description: string;
  interest: string;
  city: string;
  activityDate: string;
  maxMembers: number;
  memberCount: number;
  spotsLeft: number;
  status: CircleStatus;
  createdAt: string;
  destination: DestinationRef | null;
  host: PublicPerson;
  myRole: 'host' | 'member' | null;
  isMember: boolean;
  meetingPoint: string | null;
  meetingPointHidden: boolean;
}
export interface CircleDetail extends Circle {
  members: (PublicPerson & { role: 'host' | 'member' })[] | null;
}
export interface CircleInput {
  title: string;
  description: string;
  interest: string;
  city: string;
  destinationId: string | null;
  activityDate: string;
  meetingPoint: string | null;
  maxMembers: number;
}

export const circlesApi = {
  list: (q: Query) => page<Circle>('/circles', q),
  mine: () => get<Circle[]>('/circles/mine'),
  get: (id: string) => get<CircleDetail>(`/circles/${id}`),
  create: (body: CircleInput) => post<CircleDetail>('/circles', body),
  update: (id: string, body: Partial<CircleInput>) => put<CircleDetail>(`/circles/${id}`, body),
  setStatus: (id: string, status: 'open' | 'closed' | 'cancelled') => put<CircleDetail>(`/circles/${id}/status`, { status }),
  join: (id: string) => post<CircleDetail>(`/circles/${id}/join`),
  leave: (id: string) => del(`/circles/${id}/join`),
  removeMember: (id: string, userId: string) => del<CircleDetail>(`/circles/${id}/members/${userId}`),
};
