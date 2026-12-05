import { useEffect, useRef, useState } from 'react';
import { LogOut, MessageSquareHeart, ShieldCheck, UserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import Avatar from './Avatar';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';

export default function UserMenu() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) return null;

  async function handleLogout() {
    setOpen(false);
    await logout();
    toast.success('You have been logged out. Safe travels!');
    navigate('/login', { replace: true });
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Account menu"
        className="rounded-full ring-offset-2 transition-shadow hover:ring-2 hover:ring-primary-200"
      >
        <Avatar avatar={user.avatar} name={user.fullName} />
      </button>
      {open && (
        <div
          role="menu"
          className="animate-fade-up absolute right-0 z-40 mt-2 w-64 rounded-xl border border-line bg-white p-2 shadow-lift"
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold">{user.fullName}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <div className="my-1 border-t border-line" />
          <Link
            role="menuitem"
            to="/profile"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-primary-50"
          >
            <UserRound className="h-4 w-4 text-muted" aria-hidden /> My profile
          </Link>
          <Link
            role="menuitem"
            to="/feedback"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-primary-50"
          >
            <MessageSquareHeart className="h-4 w-4 text-muted" aria-hidden /> Send feedback
          </Link>
          {user.role === 'admin' && (
            <Link
              role="menuitem"
              to="/admin"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-primary-50"
            >
              <ShieldCheck className="h-4 w-4 text-muted" aria-hidden /> Admin panel
            </Link>
          )}
          <button
            role="menuitem"
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-primary-50"
          >
            <LogOut className="h-4 w-4 text-muted" aria-hidden /> Log out
          </button>
        </div>
      )}
    </div>
  );
}
