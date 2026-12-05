import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import TripForm, { type TripFormValues } from '../../components/trips/TripForm';
import FullPageLoader from '../../components/ui/FullPageLoader';
import Alert from '../../components/ui/Alert';
import { useToast } from '../../hooks/useToast';
import { fetchTrip, updateTrip } from '../../services/tripService';
import { getErrorMessage } from '../../services/api';
import type { TripDetail } from '../../types/trip';

function toFormValues(t: TripDetail): TripFormValues {
  return {
    destinationId: t.destinationId,
    destinationName: t.destinationName,
    title: t.title ?? '',
    startingCity: t.startingCity ?? '',
    totalBudget: String(Number(t.totalBudget)),
    durationDays: String(t.durationDays),
    startDate: t.startDate ?? '',
    endDate: t.endDate ?? '',
    travellers: String(t.travellers),
    travelStyle: t.travelStyle ?? '',
    interests: t.interests,
    mood: t.mood ?? '',
    accommodationPreference: t.accommodationPreference ?? '',
    transportationPreference: t.transportationPreference ?? '',
    notes: t.notes ?? '',
  };
}

export default function EditTripPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchTrip(id).then(setTrip).catch((err) => setError(getErrorMessage(err)));
  }, [id]);

  if (error) return <Alert variant="error">{error}</Alert>;
  if (!trip) return <FullPageLoader label="Loading trip" />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to={`/trips/${id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to trip
      </Link>
      <header>
        <h1 className="text-2xl font-bold">Edit trip</h1>
        {trip.hasItinerary && (
          <p className="mt-1 text-sm text-muted">
            Changing dates, duration or budget won’t rewrite your itinerary automatically — regenerate it from the trip page afterwards.
          </p>
        )}
      </header>
      <TripForm
        initial={toFormValues(trip)}
        submitLabel="Save changes"
        onCancel={() => navigate(`/trips/${id}`)}
        onSubmit={async (input) => {
          await updateTrip(id, input);
          toast.success('Trip updated');
          navigate(`/trips/${id}`);
        }}
      />
    </div>
  );
}
