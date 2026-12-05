import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import FullPageLoader from '../components/ui/FullPageLoader';
import ForbiddenPage from '../pages/ForbiddenPage';

/** Logged-in users only. Others go to /login and come back afterwards. */
export function ProtectedRoute({ children }: { children?: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return children ?? <Outlet />;
}

/**
 * Admins only. This is a UX guard — the real protection is the server's
 * requireRole('admin') check on every admin API.
 */
export function AdminRoute({ children }: { children?: ReactNode }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'unauthenticated') {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }
  if (user?.role !== 'admin') return <ForbiddenPage />;
  return children ?? <Outlet />;
}

/** Traveller pages: administrators have their own panel, so they are sent there instead. */
export function TravellerOnly({ children }: { children?: ReactNode }) {
  const { user } = useAuth();
  if (user?.role === 'admin') return <Navigate to="/admin" replace />;
  return children ?? <Outlet />;
}

/** Must sit inside ProtectedRoute: sends users who haven't finished onboarding there first. */
export function OnboardingGate({ children }: { children?: ReactNode }) {
  const { user } = useAuth();
  if (user && !user.onboardingCompleted) return <Navigate to="/onboarding" replace />;
  return children ?? <Outlet />;
}

/**
 * Login / signup pages: already-signed-in users are sent on. Right after logging in this also
 * fires, so it must honour the page the user was sent from (e.g. /admin), not always the dashboard.
 */
export function GuestRoute({ children }: { children?: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authenticated') {
    const from = (location.state as { from?: string } | null)?.from;
    const safe = from && from.startsWith('/') && !from.startsWith('//') ? from : '/dashboard';
    return <Navigate to={safe} replace />;
  }
  return children ?? <Outlet />;
}
