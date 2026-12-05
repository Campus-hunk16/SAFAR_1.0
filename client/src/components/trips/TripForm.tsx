import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarDays, CheckCircle2, Home, IndianRupee, MapPin, Type, Users } from 'lucide-react';
import Input from '../ui/Input';
import Select from '../ui/Select';
import Textarea from '../ui/Textarea';
import Chip from '../ui/Chip';
import Button from '../ui/Button';
import Alert from '../ui/Alert';
import Card from '../ui/Card';
import { fetchDestinations } from '../../services/destinationService';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { ACCOMMODATION_TYPES, INTERESTS, MOODS, TRANSPORT_TYPES, TRAVEL_STYLES, capitalize } from '../../constants/travel';
import { formatINR, inclusiveDays } from '../../utils/format';
import type { DestinationCard } from '../../types/destination';
import type { TripInput } from '../../types/trip';

export interface TripFormValues {
  destinationId: string | null;
  destinationName: string;
  title: string;
  startingCity: string;
  totalBudget: string;
  durationDays: string;
  startDate: string;
  endDate: string;
  travellers: string;
  travelStyle: string;
  interests: string[];
  mood: string;
  accommodationPreference: string;
  transportationPreference: string;
  notes: string;
}

export const emptyTripForm: TripFormValues = {
  destinationId: null,
  destinationName: '',
  title: '',
  startingCity: '',
  totalBudget: '',
  durationDays: '3',
  startDate: '',
  endDate: '',
  travellers: '1',
  travelStyle: '',
  interests: [],
  mood: '',
  accommodationPreference: '',
  transportationPreference: '',
  notes: '',
};

type Errors = Partial<Record<keyof TripFormValues, string>>;

interface TripFormProps {
  initial: TripFormValues;
  submitLabel: string;
  onSubmit: (input: TripInput) => Promise<void>;
  onCancel?: () => void;
}

/** Shared by Create Trip and Edit Trip. Validates on the client, then shows any server field errors. */
export default function TripForm({ initial, submitLabel, onSubmit, onCancel }: TripFormProps) {
  const [v, setV] = useState<TripFormValues>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [catalogue, setCatalogue] = useState<DestinationCard[]>([]);

  useEffect(() => {
    fetchDestinations({ limit: 50, sort: 'name' })
      .then(({ items }) => setCatalogue(items))
      .catch(() => {
        /* suggestions are optional */
      });
  }, []);

  /** Updates a field and clears its error (dates/duration clear together since they depend on each other). */
  const set = <K extends keyof TripFormValues>(key: K, value: TripFormValues[K]) => {
    setV((s) => ({ ...s, [key]: value }));
    setErrors((e) => {
      if (!(key in e) && !['startDate', 'endDate', 'durationDays'].includes(key)) return e;
      const next = { ...e };
      delete next[key];
      if (['startDate', 'endDate', 'durationDays'].includes(key)) {
        delete next.startDate;
        delete next.endDate;
        delete next.durationDays;
      }
      return next;
    });
  };

  // Typing a catalogue name links the trip to that destination guide.
  function setDestination(name: string) {
    const match = catalogue.find((d) => d.name.toLowerCase() === name.trim().toLowerCase());
    set('destinationName', name);
    setV((s) => ({ ...s, destinationId: match?.id ?? null }));
  }
  const linked = catalogue.find((d) => d.id === v.destinationId);

  const datesComplete = !!v.startDate && !!v.endDate && v.endDate >= v.startDate;
  const computedDuration = datesComplete ? inclusiveDays(v.startDate, v.endDate) : null;
  const duration = computedDuration ?? Number(v.durationDays);
  const perDay = useMemo(() => {
    const budget = Number(v.totalBudget);
    return budget > 0 && duration > 0 ? formatINR(budget / duration) : null;
  }, [v.totalBudget, duration]);

  function validate(): Errors {
    const e: Errors = {};
    if (v.destinationName.trim().length < 2) e.destinationName = 'Where are you going?';
    const budget = Number(v.totalBudget);
    if (v.totalBudget === '' || Number.isNaN(budget) || budget < 0) e.totalBudget = 'Enter your total budget in rupees';
    else if (!/^\d+(\.\d{1,2})?$/.test(v.totalBudget.trim())) e.totalBudget = 'Use numbers only, at most 2 decimals';
    if (v.endDate && !v.startDate) e.startDate = 'Add a start date too';
    if (v.startDate && v.endDate && v.endDate < v.startDate) e.endDate = 'End date must be after the start date';
    if (!Number.isInteger(duration) || duration < 1 || duration > 60) e.durationDays = 'Between 1 and 60 days';
    const travellers = Number(v.travellers);
    if (!Number.isInteger(travellers) || travellers < 1 || travellers > 20) e.travellers = 'Between 1 and 20';
    return e;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;

    setSubmitting(true);
    try {
      await onSubmit({
        destinationId: v.destinationId,
        destinationName: v.destinationName.trim(),
        title: v.title.trim() || null,
        startingCity: v.startingCity.trim() || null,
        totalBudget: Number(v.totalBudget),
        durationDays: duration,
        startDate: v.startDate || null,
        endDate: v.startDate ? v.endDate || null : null,
        travellers: Number(v.travellers),
        travelStyle: v.travelStyle || null,
        interests: v.interests,
        mood: v.mood || null,
        accommodationPreference: v.accommodationPreference || null,
        transportationPreference: v.transportationPreference || null,
        notes: v.notes.trim() || null,
      });
    } catch (err) {
      const fieldErrors = getFieldErrors(err) as Errors;
      if (Object.keys(fieldErrors).length) setErrors(fieldErrors);
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {formError && <Alert variant="error">{formError}</Alert>}

      <Card>
        <h2 className="mb-4 font-semibold">Where & when</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Input
              label="Destination"
              icon={MapPin}
              list="destination-suggestions"
              value={v.destinationName}
              onChange={(e) => setDestination(e.target.value)}
              error={errors.destinationName}
              placeholder="e.g. Udaipur"
              required
              maxLength={150}
            />
            <datalist id="destination-suggestions">
              {catalogue.map((d) => (
                <option key={d.id} value={d.name} />
              ))}
            </datalist>
            {linked && (
              <p className="mt-1.5 flex items-center gap-1 text-xs text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Linked to the SAFAR guide for {linked.name} — the AI will use it.
              </p>
            )}
          </div>
          <Input
            label="Starting city"
            icon={Home}
            value={v.startingCity}
            onChange={(e) => set('startingCity', e.target.value)}
            placeholder="e.g. Ahmedabad"
            maxLength={120}
          />
          <Input
            label="Start date"
            type="date"
            icon={CalendarDays}
            value={v.startDate}
            onChange={(e) => set('startDate', e.target.value)}
            error={errors.startDate}
            hint="Optional — leave empty if dates aren't fixed"
          />
          <Input
            label="End date"
            type="date"
            icon={CalendarDays}
            value={v.endDate}
            min={v.startDate || undefined}
            onChange={(e) => set('endDate', e.target.value)}
            error={errors.endDate}
          />
          <Input
            label="Duration (days)"
            type="number"
            min={1}
            max={60}
            value={computedDuration !== null ? String(computedDuration) : v.durationDays}
            onChange={(e) => set('durationDays', e.target.value)}
            readOnly={computedDuration !== null}
            error={errors.durationDays}
            hint={computedDuration !== null ? 'Calculated from your dates' : undefined}
            required
          />
          <Input
            label="Travellers"
            type="number"
            icon={Users}
            min={1}
            max={20}
            value={v.travellers}
            onChange={(e) => set('travellers', e.target.value)}
            error={errors.travellers}
            hint="SAFAR is built for solo trips — 1 by default"
          />
        </div>
      </Card>

      <Card>
        <h2 className="mb-4 font-semibold">Budget & stay</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Total budget (₹)"
            icon={IndianRupee}
            inputMode="decimal"
            value={v.totalBudget}
            onChange={(e) => set('totalBudget', e.target.value)}
            error={errors.totalBudget}
            hint={perDay ? `≈ ${perDay} per day` : 'Everything included: travel, stay, food'}
            placeholder="8000"
            required
          />
          <Select
            label="Accommodation"
            value={v.accommodationPreference}
            onChange={(e) => set('accommodationPreference', e.target.value)}
            placeholder="No preference"
            options={ACCOMMODATION_TYPES}
          />
          <Select
            label="Getting around"
            value={v.transportationPreference}
            onChange={(e) => set('transportationPreference', e.target.value)}
            placeholder="No preference"
            options={TRANSPORT_TYPES}
          />
        </div>
      </Card>

      <Card>
        <h2 className="mb-4 font-semibold">Make it yours</h2>
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Travel style"
              value={v.travelStyle}
              onChange={(e) => set('travelStyle', e.target.value)}
              placeholder="Any style"
              options={TRAVEL_STYLES.map((s) => ({ value: s, label: capitalize(s) }))}
            />
            <Input label="Trip name" icon={Type} value={v.title} onChange={(e) => set('title', e.target.value)} placeholder="Optional, e.g. Lakes & cafes" maxLength={150} />
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Mood</legend>
            <div className="flex flex-wrap gap-2">
              {MOODS.map((m) => (
                <Chip key={m} selected={v.mood === m} onToggle={() => set('mood', v.mood === m ? '' : m)}>
                  {capitalize(m)}
                </Chip>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Interests</legend>
            <div className="flex flex-wrap gap-2">
              {INTERESTS.map((i) => (
                <Chip
                  key={i}
                  selected={v.interests.includes(i)}
                  onToggle={() => set('interests', v.interests.includes(i) ? v.interests.filter((x) => x !== i) : [...v.interests, i])}
                >
                  {capitalize(i)}
                </Chip>
              ))}
            </div>
          </fieldset>
          <Textarea
            label="Anything else?"
            value={v.notes}
            onChange={(e) => set('notes', e.target.value)}
            placeholder="e.g. vegetarian, prefer quiet stays, nervous about night buses"
            maxLength={2000}
            rows={3}
          />
        </div>
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="lg" loading={submitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
