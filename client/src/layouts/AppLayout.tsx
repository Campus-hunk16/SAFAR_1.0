import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import Logo from '../components/Logo';
import UserMenu from '../components/UserMenu';
import { appNavItems } from './navigation';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-primary-100 text-primary-700' : 'text-muted hover:bg-primary-50 hover:text-ink'
  }`;

/** Shell for signed-in pages: top navbar on desktop, collapsible menu on mobile. */
export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setMobileOpen(false), [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-white px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
          <Link to="/dashboard" aria-label="SAFAR dashboard" className="shrink-0">
            <Logo />
          </Link>
          {/* Six sections: inline from lg up, menu button below so the bar never gets cramped. */}
          <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex">
            {appNavItems.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={linkClass}>
                <Icon className="h-4 w-4" aria-hidden /> {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <UserMenu />
            <button
              type="button"
              className="rounded-xl p-2 text-ink hover:bg-primary-50 lg:hidden"
              onClick={() => setMobileOpen((o) => !o)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            >
              {mobileOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
            </button>
          </div>
        </div>
        {mobileOpen && (
          <nav id="mobile-nav" aria-label="Main" className="animate-fade-up border-t border-line bg-white px-4 py-3 lg:hidden">
            {appNavItems.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={(s) => `${linkClass(s)} flex w-full`}>
                <Icon className="h-4 w-4" aria-hidden /> {label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}
