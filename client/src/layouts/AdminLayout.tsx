import { Suspense } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import Spinner from '../components/ui/Spinner';
import Logo from '../components/Logo';
import Avatar from '../components/Avatar';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  Activity,
  BarChart3,
  FolderTree,
  Gauge,
  LogOut,
  MapPinned,
  MessageSquareText,
  Plane,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';

const ITEMS: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/admin', label: 'Overview', icon: Gauge, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/destinations', label: 'Destinations', icon: MapPinned },
  { to: '/admin/categories', label: 'Categories', icon: FolderTree },
  { to: '/admin/trips', label: 'Trips', icon: Plane },
  { to: '/admin/recommendations', label: 'Recommendations', icon: Sparkles },
  { to: '/admin/feedback', label: 'Feedback', icon: MessageSquareText },
  { to: '/admin/moderation', label: 'Moderation', icon: ShieldAlert },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/activity', label: 'Activity log', icon: Activity },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
    isActive ? 'bg-primary text-white' : 'text-muted hover:bg-primary-50 hover:text-ink'
  }`;

/**
 * Stand-alone admin panel: its own header and sidebar, none of the traveller pages.
 * Sidebar on desktop, scrollable tab row on small screens.
 */
export default function AdminLayout() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    toast.success('Logged out of the admin panel.');
    navigate('/admin/login', { replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Link to="/admin" aria-label="Admin overview" className="shrink-0">
            <Logo />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Admin panel
          </span>
          <div className="ml-auto flex items-center gap-3">
            {user && (
              <div className="hidden items-center gap-2 sm:flex">
                <Avatar avatar={user.avatar} name={user.fullName} />
                <div className="leading-tight">
                  <p className="text-sm font-semibold">{user.fullName}</p>
                  <p className="text-xs text-muted">Administrator</p>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm font-medium text-ink hover:bg-primary-50"
            >
              <LogOut className="h-4 w-4" aria-hidden /> Log out
            </button>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <aside>
            <p className="mb-2 hidden px-3 text-xs font-semibold tracking-wide text-muted uppercase lg:block">Admin</p>
            <nav aria-label="Admin" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
              {ITEMS.map(({ to, label, icon: Icon, end }) => (
                <NavLink key={to} to={to} end={end} className={linkClass}>
                  <Icon className="h-4 w-4 shrink-0" aria-hidden /> {label}
                </NavLink>
              ))}
            </nav>
          </aside>
          <div className="min-w-0">
            <Suspense fallback={<Spinner />}>
              <Outlet />
            </Suspense>
          </div>
        </div>
      </main>
    </div>
  );
}
