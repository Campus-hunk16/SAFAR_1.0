import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { setFavorite } from '../../services/destinationService';
import { getErrorMessage } from '../../services/api';

interface FavoriteButtonProps {
  destinationId: string;
  destinationName: string;
  initial: boolean;
  variant?: 'overlay' | 'button';
  onChange?: (isFavorite: boolean) => void;
}

/**
 * Optimistic favourite toggle: flips instantly, rolls back with a toast if the
 * server call fails. Signed-out visitors are sent to log in first.
 */
export default function FavoriteButton({ destinationId, destinationName, initial, variant = 'overlay', onChange }: FavoriteButtonProps) {
  const { status } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [isFavorite, setIsFavorite] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (status !== 'authenticated') {
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }
    const next = !isFavorite;
    setIsFavorite(next);
    setBusy(true);
    try {
      await setFavorite(destinationId, next);
      onChange?.(next);
      toast.success(next ? `${destinationName} added to favourites` : `${destinationName} removed from favourites`);
    } catch (err) {
      setIsFavorite(!next);
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const label = isFavorite ? `Remove ${destinationName} from favourites` : `Add ${destinationName} to favourites`;

  if (variant === 'button') {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={isFavorite}
        aria-label={label}
        className={`inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors disabled:opacity-60 ${
          isFavorite ? 'border-rose-200 bg-rose-50 text-rose-600' : 'border-line bg-white text-ink hover:border-primary-200 hover:bg-primary-50'
        }`}
      >
        <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} aria-hidden />
        {isFavorite ? 'Favourited' : 'Favourite'}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={isFavorite}
      aria-label={label}
      className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 shadow-soft backdrop-blur transition-transform hover:scale-110 disabled:opacity-70"
    >
      <Heart className={`h-4 w-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : 'text-ink'}`} aria-hidden />
    </button>
  );
}
