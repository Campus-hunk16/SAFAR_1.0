import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Sparkles } from 'lucide-react';
import TripForm, { emptyTripForm, type TripFormValues } from '../../components/trips/TripForm';
import FullPageLoader from '../../components/ui/FullPageLoader';
import { useToast } from '../../hooks/useToast';
import { createTrip } from '../../services/tripService';
import { fetchMe } from '../../services/authService';
import { fetchDestination } from '../../services/destinationService';

/**
 * Prefills from the traveller's profile (home city, interests, mood) and, when
 * opened from a destination page (?destination=slug), from that destination.
 */
export default function CreateTripPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [initial, setInitial] = useState<TripFormValues | null>(null);

  useEffect(() => {
    const slug = params.get('destination');
    Promise.allSettled([fetchMe(), slug ? fetchDestination(slug) : Promise.resolve(null)]).then(([me, dest]) => {
      const profile = me.status === 'fulfilled' ? me.value : null;
      const destination = dest.status === 'fulfilled' ? dest.value : null;
      setInitial({
        ...emptyTripForm,
        destinationId: destination?.id ?? null,
        destinationName: destination?.name ?? '',
        startingCity: profile?.profile.homeCity ?? '',
        interests: profile?.preferences.interests ?? [],
        mood: profile?.preferences.travelMood ?? '',
      });
    });
  }, [params]);

  if (!initial) return <FullPageLoader label="Preparing your trip form" />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/trips" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> My trips
      </Link>
      <header>
        <p className="flex items-center gap-1.5 text-sm font-medium text-primary">
          <Sparkles className="h-4 w-4" aria-hidden /> New trip
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Plan a solo trip</h1>
        <p className="mt-1 text-muted">Tell us the basics — SAFAR’s AI will turn them into a day-by-day plan that fits your budget and pace.</p>
      </header>
      <TripForm
        initial={initial}
        submitLabel="Create trip & plan with AI"
        onCancel={() => navigate(-1)}
        onSubmit={async (input) => {
          const trip = await createTrip(input);
          toast.success('Trip created! Generating your itinerary…');
          navigate(`/trips/${trip.id}?generate=1`, { replace: true });
        }}
      />
    </div>
  );
}
