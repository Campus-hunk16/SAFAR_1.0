import { api, type ApiSuccess } from './api';
import type { AvatarKey } from '../constants/avatars';
import type { PageMeta } from '../types/destination';

type Query = Record<string, string | number | boolean | undefined>;
const clean = (q: Query) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== ''));

async function getPage<T>(path: string, query: Query = {}) {
  const res = await api.get<ApiSuccess<T[]>>(path, { params: clean(query) });
  return { items: res.data.data, meta: res.data.meta as unknown as PageMeta & Record<string, unknown> };
}
const get = async <T>(path: string) => (await api.get<ApiSuccess<T>>(path)).data.data;
const post = async <T>(path: string, body: unknown) => (await api.post<ApiSuccess<T>>(path, body)).data.data;
const put = async <T>(path: string, body: unknown) => (await api.put<ApiSuccess<T>>(path, body)).data.data;
const del = async (path: string) => {
  await api.delete(path);
};

// ---------------------------------------------------------------- types
export interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  newUsers7d: number;
  activeUsers7d: number;
  totalTrips: number;
  newTrips7d: number;
  itineraries: number;
  totalDestinations: number;
  publishedDestinations: number;
  totalFeedback: number;
  newFeedback: number;
  averageRating: string | null;
  shiviMessages7d: number;
}
export interface ActivityEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  adminName: string | null;
  adminEmail: string | null;
}
export interface AdminDashboard {
  stats: AdminStats;
  popularDestinations: { id: string; name: string; slug: string; favorites: number; trips: number }[];
  recentActivity: ActivityEntry[];
  recentSignups: { id: string; fullName: string; email: string; createdAt: string }[];
}
export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
  onboardingCompleted: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  avatar: AvatarKey | null;
  tripCount: number;
}
export interface AdminUserDetail extends AdminUser {
  homeCity: string | null;
  travelPersonality: string | null;
  dreamDestination: string | null;
  interests: string[] | null;
  preferredBudget: string | null;
  travelPace: string | null;
  favoriteCount: number;
  chatCount: number;
  feedbackCount: number;
  activeSessions: number;
}
export interface AdminTrip {
  id: string;
  title: string | null;
  destinationName: string;
  startDate: string | null;
  endDate: string | null;
  durationDays: number;
  totalBudget: string;
  status: 'upcoming' | 'ongoing' | 'completed';
  createdAt: string;
  userId: string;
  userName: string;
  userEmail: string;
  hasItinerary: boolean;
  expenseCount: number;
}
export interface AdminDestinationRow {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  state: string | null;
  country: string;
  budgetLevel: string;
  categories: { name: string; slug: string }[];
  image: { url: string; alt: string; credit: string | null } | null;
  favoriteCount: number;
  tripCount: number;
  isPublished: boolean;
  updatedAt: string;
}
export interface DestinationImageInput {
  url: string;
  alt: string;
  credit: string | null;
}
export interface DestinationForm {
  name: string;
  slug?: string;
  city: string | null;
  state: string | null;
  country: string;
  shortDescription: string;
  description: string;
  budgetLevel: string;
  estDailyBudgetMin: number | null;
  estDailyBudgetMax: number | null;
  bestTimeToVisit: string | null;
  attractions: string[];
  activities: string[];
  foodRecommendations: string[];
  travelTips: string[];
  personalities: string[];
  interests: string[];
  travelStyles: string[];
  categoryIds: string[];
  images: DestinationImageInput[];
  isPublished: boolean;
}
export interface AdminDestination extends Omit<DestinationForm, 'estDailyBudgetMin' | 'estDailyBudgetMax'> {
  id: string;
  slug: string;
  estDailyBudgetMin: string | null;
  estDailyBudgetMax: string | null;
}
export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  sortOrder: number;
  destinationCount: number;
}
export interface AdminRecommendation {
  id: string;
  destinationId: string;
  destinationName: string;
  title: string;
  reason: string | null;
  personality: string | null;
  interest: string | null;
  priority: number;
  isActive: boolean;
}
export interface FeedbackItem {
  id: string;
  type: 'feedback' | 'bug' | 'suggestion';
  rating: number | null;
  subject: string;
  message: string;
  status: 'new' | 'in_review' | 'resolved' | 'dismissed';
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
  userName?: string | null;
  userEmail?: string | null;
}
export interface SeriesPoint {
  date: string;
  count: number;
}
export interface Breakdown {
  key: string | number;
  count: number;
}
export interface AdminAnalytics {
  signupsByDay: SeriesPoint[];
  tripsByDay: SeriesPoint[];
  shiviMessagesByDay: SeriesPoint[];
  personalities: Breakdown[];
  tripBudgets: Breakdown[];
  topDestinations: Breakdown[];
  feedbackByType: Breakdown[];
  ratings: Breakdown[];
}
export interface AdminSettings {
  environment: string;
  database: { connected: boolean; postgresVersion: string; migrations: { filename: string; applied_at: string }[] };
  ai: { configured: boolean; model: string; fallbackModel: string };
  limits: Record<string, number>;
  security: Record<string, string | number>;
}

// ---------------------------------------------------------------- calls
export const adminApi = {
  dashboard: () => get<AdminDashboard>('/admin/dashboard'),
  analytics: () => get<AdminAnalytics>('/admin/analytics'),
  settings: () => get<AdminSettings>('/admin/settings'),
  activity: (q: Query) => getPage<ActivityEntry>('/admin/activity-logs', q),

  users: (q: Query) => getPage<AdminUser>('/admin/users', q),
  user: (id: string) => get<AdminUserDetail>(`/admin/users/${id}`),
  setUserStatus: (id: string, status: AdminUser['status']) => put<AdminUserDetail>(`/admin/users/${id}/status`, { status }),
  setUserRole: (id: string, role: AdminUser['role']) => put<AdminUserDetail>(`/admin/users/${id}/role`, { role }),

  trips: (q: Query) => getPage<AdminTrip>('/admin/trips', q),

  destinations: (q: Query) => getPage<AdminDestinationRow>('/admin/destinations', q),
  destination: (id: string) => get<AdminDestination>(`/admin/destinations/${id}`),
  createDestination: (body: DestinationForm) => post<AdminDestination>('/admin/destinations', body),
  updateDestination: (id: string, body: DestinationForm) => put<AdminDestination>(`/admin/destinations/${id}`, body),
  deleteDestination: (id: string) => del(`/admin/destinations/${id}`),

  categories: () => get<AdminCategory[]>('/admin/categories'),
  createCategory: (body: Partial<AdminCategory>) => post<AdminCategory>('/admin/categories', body),
  updateCategory: (id: string, body: Partial<AdminCategory>) => put<AdminCategory>(`/admin/categories/${id}`, body),
  deleteCategory: (id: string) => del(`/admin/categories/${id}`),

  recommendations: () => get<AdminRecommendation[]>('/admin/recommendations'),
  createRecommendation: (body: Partial<AdminRecommendation>) => post<AdminRecommendation>('/admin/recommendations', body),
  updateRecommendation: (id: string, body: Partial<AdminRecommendation>) => put<AdminRecommendation>(`/admin/recommendations/${id}`, body),
  deleteRecommendation: (id: string) => del(`/admin/recommendations/${id}`),

  feedback: (q: Query) => getPage<FeedbackItem>('/admin/feedback', q),
  updateFeedback: (id: string, body: { status?: FeedbackItem['status']; adminNote?: string | null }) => put<FeedbackItem>(`/admin/feedback/${id}`, body),
};

// ---------------------------------------------------------------- moderation
export interface ContentReport {
  id: string;
  contentType: 'post' | 'comment' | 'circle' | 'user';
  contentId: string;
  reason: string;
  details: string | null;
  status: 'open' | 'reviewed' | 'actioned' | 'dismissed';
  createdAt: string;
  reviewedAt: string | null;
  reporterName: string;
  reporterEmail: string;
  reportCount: number;
  targetTitle: string | null;
  targetText: string | null;
  targetStatus: string | null;
  commentPostId: string | null;
  ownerId: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
}
export interface AdminPost {
  id: string;
  title: string;
  excerpt: string;
  tags: string[];
  status: 'published' | 'hidden' | 'removed';
  createdAt: string;
  authorName: string;
  authorEmail: string;
  commentCount: number;
  likeCount: number;
  openReports: number;
}
export interface AdminCircle {
  id: string;
  title: string;
  city: string;
  interest: string;
  activityDate: string;
  maxMembers: number;
  memberCount: number;
  status: 'open' | 'closed' | 'cancelled' | 'completed' | 'removed';
  createdAt: string;
  hostName: string;
  hostEmail: string;
  openReports: number;
}
export const moderationApi = {
  reports: (q: Query) => getPage<ContentReport>('/admin/reports', q),
  resolveReport: (id: string, status: 'reviewed' | 'actioned' | 'dismissed') => put(`/admin/reports/${id}`, { status }),
  posts: (q: Query) => getPage<AdminPost>('/admin/community/posts', q),
  setPostStatus: (id: string, status: AdminPost['status']) => put(`/admin/community/posts/${id}/status`, { status }),
  setCommentStatus: (id: string, status: AdminPost['status']) => put(`/admin/community/comments/${id}/status`, { status }),
  circles: (q: Query) => getPage<AdminCircle>('/admin/circles', q),
  setCircleStatus: (id: string, status: 'open' | 'closed' | 'cancelled' | 'removed') => put(`/admin/circles/${id}/status`, { status }),
};

// Traveller-side feedback
export const feedbackApi = {
  submit: (body: { type: FeedbackItem['type']; rating: number | null; subject: string; message: string }) => post<FeedbackItem>('/feedback', body),
  mine: () => get<FeedbackItem[]>('/feedback'),
};
