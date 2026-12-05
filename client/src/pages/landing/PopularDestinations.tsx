import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, MapPinned, RefreshCw } from 'lucide-react';
import DestinationCard, { DestinationCardSkeleton, destinationPath } from '../../components/destinations/DestinationCard';
import ButtonLink from '../../components/ui/ButtonLink';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';
import SectionHeading from './SectionHeading';
import { fetchDestinations } from '../../services/destinationService';
import { getErrorMessage } from '../../services/api';
import type { DestinationCard as Destination } from '../../types/destination';

/** Live from the database — no hard-coded destinations on the landing page. */
export default function PopularDestinations() {
  const [items, setItems] = useState<Destination[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    setItems(null);
    fetchDestinations({ limit: 6 })
      .then(({ items }) => setItems(items))
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  useEffect(load, [load]);

  return (
    <section id="destinations" className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Popular destinations"
          title="Places that are wonderful to explore alone"
          description="Hand-picked solo-friendly destinations, each with attractions, food, tips and estimated daily budgets."
        />

        <div className="mt-10">
          {error ? (
            <div className="mx-auto max-w-md space-y-3 text-center">
              <Alert variant="error">{error}</Alert>
              <Button variant="secondary" onClick={load}>
                <RefreshCw className="h-4 w-4" aria-hidden /> Try again
              </Button>
            </div>
          ) : items === null ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading destinations">
              {Array.from({ length: 6 }, (_, i) => (
                <DestinationCardSkeleton key={i} />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState icon={MapPinned} title="No destinations yet" description="Destinations added by the SAFAR team will appear here." />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((d) => (
                <DestinationCard
                  key={d.id}
                  destination={d}
                  action={
                    <ButtonLink to={destinationPath(d)} variant="secondary" size="sm" className="w-full">
                      View destination <ArrowRight className="h-4 w-4" aria-hidden />
                    </ButtonLink>
                  }
                />
              ))}
            </div>
          )}
          {items && items.length > 0 && (
            <div className="mt-10 text-center">
              <ButtonLink to="/discover" size="lg">
                Explore all destinations <ArrowRight className="h-4 w-4" aria-hidden />
              </ButtonLink>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
