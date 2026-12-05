import { useState } from 'react';
import { Lightbulb, Moon, Plus, Repeat, Sun, Sunrise, Trash2, Utensils } from 'lucide-react';
import Card from '../ui/Card';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import Alert from '../ui/Alert';
import { formatDateOnly, formatINR } from '../../utils/format';
import { humanize } from '../../constants/travel';
import type { ActivityCategory, Itinerary, ItineraryActivity, ItineraryDay, TimeOfDay } from '../../types/trip';

const SLOTS: { value: TimeOfDay; label: string; icon: typeof Sun }[] = [
  { value: 'morning', label: 'Morning', icon: Sunrise },
  { value: 'afternoon', label: 'Afternoon', icon: Sun },
  { value: 'evening', label: 'Evening', icon: Moon },
];
const CATEGORIES: ActivityCategory[] = ['sightseeing', 'activity', 'food', 'transport', 'rest', 'other'];

/** Read-only, day-by-day itinerary. */
export function ItineraryDays({ days }: { days: ItineraryDay[] }) {
  return (
    <ol className="space-y-4">
      {days.map((day) => (
        <li key={day.dayNumber}>
          <Card padding="none" className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-lavender/60 px-5 py-3">
              <div>
                <p className="text-xs font-semibold tracking-wide text-primary uppercase">
                  Day {day.dayNumber}
                  {day.date ? ` · ${formatDateOnly(day.date, { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}
                </p>
                <h3 className="font-semibold">{day.title}</h3>
              </div>
              <Badge tone="neutral">≈ {formatINR(day.estimatedCost)} est.</Badge>
            </div>
            <div className="divide-y divide-line">
              {SLOTS.map(({ value, label, icon: Icon }) => {
                const items = day.activities.filter((a) => a.timeOfDay === value);
                if (!items.length) return null;
                return (
                  <div key={value} className="grid gap-2 px-5 py-4 sm:grid-cols-[7rem_1fr]">
                    <p className="flex items-center gap-1.5 text-sm font-medium text-muted">
                      <Icon className="h-4 w-4" aria-hidden /> {label}
                    </p>
                    <ul className="space-y-3">
                      {items.map((a, i) => (
                        <li key={a.id ?? i} className="flex gap-3">
                          <span className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${a.category === 'food' ? 'bg-amber-50 text-amber-700' : 'bg-primary-100 text-primary'}`}>
                            {a.category === 'food' ? <Utensils className="h-3.5 w-3.5" aria-hidden /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-medium">
                              {a.title}
                              {Number(a.estimatedCost) > 0 && <span className="ml-2 text-xs font-normal text-muted">≈ {formatINR(a.estimatedCost)}</span>}
                            </p>
                            {a.placeName && <p className="text-xs text-primary-700">{a.placeName}</p>}
                            {a.description && <p className="mt-0.5 text-sm text-ink/75">{a.description}</p>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
            {(day.travelTips.length > 0 || day.alternatives.length > 0) && (
              <div className="grid gap-4 border-t border-line bg-white px-5 py-4 text-sm sm:grid-cols-2">
                {day.travelTips.length > 0 && (
                  <div>
                    <p className="flex items-center gap-1.5 font-medium">
                      <Lightbulb className="h-4 w-4 text-amber-500" aria-hidden /> Tips
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink/75">
                      {day.travelTips.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {day.alternatives.length > 0 && (
                  <div>
                    <p className="flex items-center gap-1.5 font-medium">
                      <Repeat className="h-4 w-4 text-primary" aria-hidden /> Alternatives
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink/75">
                      {day.alternatives.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Card>
        </li>
      ))}
    </ol>
  );
}

const fieldCls =
  'w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm focus:border-primary focus:ring-2 focus:ring-primary-100 focus:outline-none';

interface EditorProps {
  itinerary: Itinerary;
  saving: boolean;
  onSave: (draft: { summary: string; totalEstimatedCost: number; days: ItineraryDay[] }) => void;
  onCancel: () => void;
}

/** Inline editor: change, add or remove activities and day titles. */
export function ItineraryEditor({ itinerary, saving, onSave, onCancel }: EditorProps) {
  const [summary, setSummary] = useState(itinerary.summary);
  const [days, setDays] = useState<ItineraryDay[]>(() => structuredClone(itinerary.days));
  const [error, setError] = useState<string | null>(null);

  const updateDay = (di: number, patch: Partial<ItineraryDay>) => setDays((ds) => ds.map((d, i) => (i === di ? { ...d, ...patch } : d)));
  const updateActivity = (di: number, ai: number, patch: Partial<ItineraryActivity>) =>
    updateDay(di, { activities: days[di].activities.map((a, i) => (i === ai ? { ...a, ...patch } : a)) });

  function save() {
    for (const d of days) {
      if (d.title.trim().length < 2) return setError(`Day ${d.dayNumber} needs a title.`);
      if (!d.activities.length) return setError(`Day ${d.dayNumber} needs at least one activity.`);
      if (d.activities.some((a) => a.title.trim().length < 2)) return setError(`Every activity on day ${d.dayNumber} needs a title.`);
      if (d.activities.some((a) => !(Number(a.estimatedCost) >= 0))) return setError(`Costs on day ${d.dayNumber} must be 0 or more.`);
    }
    if (summary.trim().length < 10) return setError('Please keep a short summary (at least 10 characters).');
    setError(null);
    // Day cost = sum of its activities, so totals stay honest after edits.
    const recalculated = days.map((d) => ({ ...d, estimatedCost: d.activities.reduce((s, a) => s + (Number(a.estimatedCost) || 0), 0) }));
    onSave({ summary: summary.trim(), totalEstimatedCost: recalculated.reduce((s, d) => s + d.estimatedCost, 0), days: recalculated });
  }

  return (
    <div className="space-y-4">
      {error && <Alert variant="error">{error}</Alert>}
      <Card>
        <label className="text-sm font-medium" htmlFor="summary">
          Summary
        </label>
        <textarea id="summary" value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} className={`${fieldCls} mt-1.5`} maxLength={1500} />
      </Card>
      {days.map((day, di) => (
        <Card key={day.dayNumber}>
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold tracking-wide text-primary uppercase">Day {day.dayNumber}</span>
            <input aria-label={`Day ${day.dayNumber} title`} value={day.title} onChange={(e) => updateDay(di, { title: e.target.value })} className={`${fieldCls} font-semibold`} maxLength={150} />
          </div>
          <ul className="mt-4 space-y-3">
            {day.activities.map((a, ai) => (
              <li key={ai} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[8rem_1fr_7rem_auto]">
                <select aria-label="Time of day" value={a.timeOfDay} onChange={(e) => updateActivity(di, ai, { timeOfDay: e.target.value as TimeOfDay })} className={fieldCls}>
                  {SLOTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <div className="space-y-2">
                  <input aria-label="Activity" value={a.title} onChange={(e) => updateActivity(di, ai, { title: e.target.value })} className={fieldCls} placeholder="Activity" maxLength={200} />
                  <input aria-label="Place" value={a.placeName ?? ''} onChange={(e) => updateActivity(di, ai, { placeName: e.target.value })} className={fieldCls} placeholder="Place (optional)" maxLength={200} />
                  <textarea aria-label="Description" value={a.description ?? ''} onChange={(e) => updateActivity(di, ai, { description: e.target.value })} className={fieldCls} placeholder="Notes (optional)" rows={2} maxLength={1000} />
                </div>
                <div className="space-y-2">
                  <select aria-label="Category" value={a.category} onChange={(e) => updateActivity(di, ai, { category: e.target.value as ActivityCategory })} className={fieldCls}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {humanize(c)}
                      </option>
                    ))}
                  </select>
                  <input aria-label="Estimated cost in rupees" type="number" min={0} value={String(a.estimatedCost)} onChange={(e) => updateActivity(di, ai, { estimatedCost: e.target.value })} className={fieldCls} />
                </div>
                <button
                  type="button"
                  onClick={() => updateDay(di, { activities: day.activities.filter((_, i) => i !== ai) })}
                  className="self-start rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600"
                  aria-label={`Remove ${a.title || 'activity'}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <Button
            variant="ghost"
            size="sm"
            className="mt-3"
            onClick={() =>
              updateDay(di, {
                activities: [...day.activities, { timeOfDay: 'afternoon', title: '', description: '', placeName: '', category: 'activity', estimatedCost: 0 }],
              })
            }
          >
            <Plus className="h-4 w-4" aria-hidden /> Add activity
          </Button>
        </Card>
      ))}
      <div className="sticky bottom-4 flex justify-end gap-2 rounded-xl border border-line bg-white/90 p-3 shadow-lift backdrop-blur">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button onClick={save} loading={saving}>
          Save itinerary
        </Button>
      </div>
    </div>
  );
}
