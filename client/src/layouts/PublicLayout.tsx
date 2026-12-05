import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import Logo from '../components/Logo';
import ButtonLink from '../components/ui/ButtonLink';
import { useAuth } from '../hooks/useAuth';

/** Section anchors on the landing page (work from any public page). */
const sections = [
  { href: '/#about', label: 'About' },
  { href: '/#features', label: 'Features' },
  { href: '/discover', label: 'Discover' },
  { href: '/#how-it-works', label: 'How it works' },
  { href: '/#community', label: 'Community' },
];

/**
 * `contained` wraps the page in the standard content container — used for app
 * pages shown to visitors (Discover, destination details). The landing page
 * manages its own full-width sections, so it is not contained.
 */
export default function PublicLayout({ contained = false }: { contained?: boolean }) {
  const { status } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname, location.hash]);

  const authButtons =
    status === 'authenticated' ? (
      <ButtonLink to="/dashboard" size="sm">
        Go to dashboard
      </ButtonLink>
    ) : status === 'unauthenticated' ? (
      <>
        <ButtonLink to="/login" variant="ghost" size="sm">
          Login
        </ButtonLink>
        <ButtonLink to="/signup" size="sm">
          Sign Up
        </ButtonLink>
      </>
    ) : null;

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-white px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-line/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="SAFAR home">
            <Logo />
          </Link>
          <nav aria-label="Sections" className="hidden items-center gap-1 lg:flex">
            {sections.map((s) => (
              <a key={s.href} href={s.href} className="rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-ink">
                {s.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 sm:flex">{authButtons}</div>
            <button
              type="button"
              className="rounded-xl p-2 text-ink hover:bg-primary-50 lg:hidden"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls="public-mobile-nav"
              aria-label={open ? 'Close menu' : 'Open menu'}
            >
              {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
            </button>
          </div>
        </div>
        {open && (
          <nav id="public-mobile-nav" aria-label="Sections" className="animate-fade-up border-t border-line bg-white px-4 py-3 lg:hidden">
            {sections.map((s) => (
              <a
                key={s.href}
                href={s.href}
                onClick={() => setOpen(false)}
                className="block rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-primary-50"
              >
                {s.label}
              </a>
            ))}
            <div className="mt-2 flex gap-2 border-t border-line pt-3 sm:hidden">{authButtons}</div>
          </nav>
        )}
      </header>

      <main id="main" className="flex-1">
        {contained ? (
          <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
            <Outlet />
          </div>
        ) : (
          <Outlet />
        )}
      </main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-3 max-w-xs text-sm text-muted">
              Your AI Travel Companion for Every Solo Adventure. Making solo travel feel easy, personal, and less lonely.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold">Explore</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              {sections.map((s) => (
                <li key={s.href}>
                  <a href={s.href} className="hover:text-ink">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-sm font-semibold">Account</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li>
                <Link to="/signup" className="hover:text-ink">
                  Create an account
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-ink">
                  Log in
                </Link>
              </li>
              <li>
                <Link to="/forgot-password" className="hover:text-ink">
                  Reset password
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line">
          <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-muted sm:px-6">
            © {new Date().getFullYear()} SAFAR · Destination photos from Wikimedia Commons, credited on each image.
          </p>
        </div>
      </footer>
    </div>
  );
}
