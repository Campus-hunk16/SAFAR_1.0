import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import PublicLayout from '../layouts/PublicLayout';
import AuthLayout from '../layouts/AuthLayout';
import AppLayout from '../layouts/AppLayout';
import { AdminRoute, GuestRoute, OnboardingGate, ProtectedRoute, TravellerOnly } from './guards';
import AdminLoginPage from '../pages/admin/AdminLoginPage';
import OnboardingPage from '../pages/OnboardingPage';
import HomePage from '../pages/HomePage';
import NotFoundPage from '../pages/NotFoundPage';
import LoginPage from '../pages/auth/LoginPage';
import SignupPage from '../pages/auth/SignupPage';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import ResetPasswordPage from '../pages/auth/ResetPasswordPage';
import DashboardPage from '../pages/DashboardPage';
import AdaptiveLayout from '../layouts/AdaptiveLayout';
import DiscoverPage from '../pages/DiscoverPage';
import DestinationDetailPage from '../pages/DestinationDetailPage';
import TripsPage from '../pages/trips/TripsPage';
import CreateTripPage from '../pages/trips/CreateTripPage';
import TripDetailPage from '../pages/trips/TripDetailPage';
import EditTripPage from '../pages/trips/EditTripPage';
import ShiviPage from '../pages/ShiviPage';
import ProfilePage from '../pages/ProfilePage';
import FeedbackPage from '../pages/FeedbackPage';
import type { ComponentType, LazyExoticComponent } from 'react';

// Journal and community screens load on first visit, keeping the initial bundle small.
const JournalPage = lazy(() => import('../pages/journal/JournalPage'));
const JournalEntryPage = lazy(() => import('../pages/journal/JournalEntryPage'));
const JournalEditorPage = lazy(() => import('../pages/journal/JournalEditorPage'));
const CommunityPage = lazy(() => import('../pages/community/CommunityPage'));
const PostPage = lazy(() => import('../pages/community/PostPage'));
const CirclesPage = lazy(() => import('../pages/community/CirclesPage'));
const CirclePage = lazy(() => import('../pages/community/CirclePage'));
const CircleFormPage = lazy(() => import('../pages/community/CircleFormPage'));

function lazyPage(Page: LazyExoticComponent<ComponentType>) {
  return (
    <Suspense fallback={<FullPageLoader label="Loading" />}>
      <Page />
    </Suspense>
  );
}
import FullPageLoader from '../components/ui/FullPageLoader';

// Admin screens are only downloaded by admins, keeping the traveller bundle small.
const AdminLayout = lazy(() => import('../layouts/AdminLayout'));
const AdminOverviewPage = lazy(() => import('../pages/admin/AdminOverviewPage'));
const AdminUsersPage = lazy(() => import('../pages/admin/AdminUsersPage'));
const AdminDestinationsPage = lazy(() => import('../pages/admin/AdminDestinationsPage'));
const AdminDestinationEditPage = lazy(() => import('../pages/admin/AdminDestinationEditPage'));
const AdminCategoriesPage = lazy(() => import('../pages/admin/AdminCategoriesPage'));
const AdminTripsPage = lazy(() => import('../pages/admin/AdminTripsPage'));
const AdminRecommendationsPage = lazy(() => import('../pages/admin/AdminRecommendationsPage'));
const AdminFeedbackPage = lazy(() => import('../pages/admin/AdminFeedbackPage'));
const AdminModerationPage = lazy(() => import('../pages/admin/AdminModerationPage'));
const AdminAnalyticsPage = lazy(() => import('../pages/admin/AdminAnalyticsPage'));
const AdminActivityPage = lazy(() => import('../pages/admin/AdminActivityPage'));
const AdminSettingsPage = lazy(() => import('../pages/admin/AdminSettingsPage'));

const AdminShell = () => (
  <Suspense fallback={<FullPageLoader label="Loading admin panel" />}>
    <AdminLayout />
  </Suspense>
);

/**
 * Central route table.
 * - Public pages: anyone.
 * - Guest pages (login/signup): signed-out users only.
 * - App pages: signed-in users only (ProtectedRoute).
 * - Admin pages: wrapped in <AdminRoute> (role re-checked by the API on every request).
 */
export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>
        {/* Reachable whether or not someone is signed in (it's a link from an email). */}
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>

      {/* Separate sign-in page for administrators (username + password). */}
      <Route path="/admin/login" element={<AdminLoginPage />} />

      <Route element={<ProtectedRoute />}>
        {/* Traveller pages: administrators are sent to their own panel instead. */}
        <Route element={<TravellerOnly />}>
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route element={<OnboardingGate />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/trips" element={<TripsPage />} />
              <Route path="/trips/new" element={<CreateTripPage />} />
              <Route path="/trips/:id" element={<TripDetailPage />} />
              <Route path="/trips/:id/edit" element={<EditTripPage />} />
              <Route path="/shivi" element={<ShiviPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/feedback" element={<FeedbackPage />} />
              <Route path="/journal" element={lazyPage(JournalPage)} />
              <Route path="/journal/new" element={lazyPage(JournalEditorPage)} />
              <Route path="/journal/:id" element={lazyPage(JournalEntryPage)} />
              <Route path="/journal/:id/edit" element={lazyPage(JournalEditorPage)} />
              <Route path="/community" element={lazyPage(CommunityPage)} />
              <Route path="/community/posts/:id" element={lazyPage(PostPage)} />
              <Route path="/community/circles" element={lazyPage(CirclesPage)} />
              <Route path="/community/circles/new" element={lazyPage(CircleFormPage)} />
              <Route path="/community/circles/:id" element={lazyPage(CirclePage)} />
              <Route path="/community/circles/:id/edit" element={lazyPage(CircleFormPage)} />
            </Route>
          </Route>
        </Route>
      </Route>

      {/* Admin panel: its own layout (no traveller navigation); signed-out visitors go to /admin/login. */}
      <Route element={<AdminRoute />}>
        <Route path="/admin" element={<AdminShell />}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="destinations" element={<AdminDestinationsPage />} />
          <Route path="destinations/new" element={<AdminDestinationEditPage />} />
          <Route path="destinations/:id" element={<AdminDestinationEditPage />} />
          <Route path="categories" element={<AdminCategoriesPage />} />
          <Route path="trips" element={<AdminTripsPage />} />
          <Route path="recommendations" element={<AdminRecommendationsPage />} />
          <Route path="feedback" element={<AdminFeedbackPage />} />
          <Route path="moderation" element={<AdminModerationPage />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
          <Route path="activity" element={<AdminActivityPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
        </Route>
      </Route>

      <Route element={<AdaptiveLayout />}>
        <Route path="/discover" element={<DiscoverPage />} />
        <Route path="/destinations/:slug" element={<DestinationDetailPage />} />
      </Route>

      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
