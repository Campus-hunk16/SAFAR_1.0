import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Home, MapPin, Sparkles } from 'lucide-react';
import Logo from '../components/Logo';
import Button from '../components/ui/Button';
import Chip from '../components/ui/Chip';
import OptionCard from '../components/ui/OptionCard';
import Input from '../components/ui/Input';
import Alert from '../components/ui/Alert';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { completeOnboarding } from '../services/profileService';
import { getErrorMessage } from '../services/api';
import { BUDGETS, INTERESTS, MOODS, PACES, PERSONALITIES, capitalize, type Budget, type Pace } from '../constants/travel';
import { firstName } from '../utils/format';
import type { TravelPersonality } from '../types/auth';

const STEPS = [
  { title: 'What kind of solo traveller are you?', subtitle: 'This shapes every recommendation Shivi makes for you.' },
  { title: 'What do you love doing on a trip?', subtitle: 'Pick as many as you like — or skip for now.' },
  { title: 'How do you like to travel?', subtitle: 'Your usual budget, mood and pace. All optional.' },
  { title: 'A little about you', subtitle: 'Helps us suggest trips that start from home. Optional.' },
] as const;

export default function OnboardingPage() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [personality, setPersonality] = useState<TravelPersonality | null>(null);
  const [interests, setInterests] = useState<string[]>([]);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [mood, setMood] = useState<string | null>(null);
  const [pace, setPace] = useState<Pace | null>(null);
  const [dreamDestination, setDreamDestination] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [personalityError, setPersonalityError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (user?.onboardingCompleted) return <Navigate to="/dashboard" replace />;

  const isLast = step === STEPS.length - 1;
  const toggleInterest = (i: string) =>
    setInterests((list) => (list.includes(i) ? list.filter((x) => x !== i) : [...list, i]));

  function next() {
    if (step === 0 && !personality) {
      setPersonalityError(true);
      return;
    }
    setStep((s) => s + 1);
  }

  /** "Skip" clears that step's answers so skipping really means "no answer". */
  function skip() {
    if (step === 1) setInterests([]);
    if (step === 2) {
      setBudget(null);
      setMood(null);
      setPace(null);
    }
    if (step === 3) {
      setDreamDestination('');
      setHomeCity('');
      void finish({ dreamDestination: '', homeCity: '' });
      return;
    }
    setStep((s) => s + 1);
  }

  async function finish(override?: { dreamDestination: string; homeCity: string }) {
    if (!personality) {
      setStep(0);
      setPersonalityError(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const me = await completeOnboarding({
        travelPersonality: personality,
        interests,
        preferredBudget: budget,
        travelMood: mood,
        travelPace: pace,
        dreamDestination: (override?.dreamDestination ?? dreamDestination).trim() || null,
        homeCity: (override?.homeCity ?? homeCity).trim() || null,
      });
      setUser(me.user);
      toast.success('All set! Your travel profile is ready.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <span className="text-sm text-muted">
          Step {step + 1} of {STEPS.length}
        </span>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
        <div
          className="h-1.5 overflow-hidden rounded-full bg-primary-100"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
          aria-label="Onboarding progress"
        >
          <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>

        {step === 0 && user && (
          <p className="mt-8 inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-3 py-1 text-xs font-medium text-primary-700">
            <Sparkles className="h-3.5 w-3.5" aria-hidden /> Welcome, {firstName(user.fullName)} — let’s personalise SAFAR
          </p>
        )}
        <h1 className={`${step === 0 ? 'mt-3' : 'mt-8'} text-2xl font-bold sm:text-3xl`}>{STEPS[step].title}</h1>
        <p className="mt-1 text-muted">{STEPS[step].subtitle}</p>

        <section key={step} className="animate-fade-up mt-6">
          {error && (
            <div className="mb-4">
              <Alert variant="error">{error}</Alert>
            </div>
          )}

          {step === 0 && (
            <>
              <div role="radiogroup" aria-label="Travel personality" className="grid gap-3 sm:grid-cols-2">
                {PERSONALITIES.map((p) => (
                  <OptionCard
                    key={p.value}
                    selected={personality === p.value}
                    onSelect={() => {
                      setPersonality(p.value);
                      setPersonalityError(false);
                    }}
                    title={p.label}
                    description={p.tagline}
                    icon={<p.icon className="h-5 w-5" aria-hidden />}
                  >
                    <span className="mt-2 flex flex-wrap gap-1.5">
                      {p.traits.map((t) => (
                        <span key={t} className="rounded-full bg-white px-2 py-0.5 text-xs text-muted ring-1 ring-line">
                          {t}
                        </span>
                      ))}
                    </span>
                  </OptionCard>
                ))}
              </div>
              {personalityError && (
                <p role="alert" className="mt-3 text-sm text-red-600">
                  Choose the personality that fits you best — you can change it later.
                </p>
              )}
            </>
          )}

          {step === 1 && (
            <div className="flex flex-wrap gap-2" aria-label="Interests">
              {INTERESTS.map((i) => (
                <Chip key={i} selected={interests.includes(i)} onToggle={() => toggleInterest(i)}>
                  {capitalize(i)}
                </Chip>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Usual budget</legend>
                <div role="radiogroup" aria-label="Usual budget" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {BUDGETS.map((b) => (
                    <OptionCard
                      key={b.value}
                      selected={budget === b.value}
                      onSelect={() => setBudget(budget === b.value ? null : b.value)}
                      title={b.label}
                      description={b.hint}
                    />
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">Rough per-day estimates for a solo traveller, not live prices.</p>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Travel mood</legend>
                <div className="flex flex-wrap gap-2">
                  {MOODS.map((m) => (
                    <Chip key={m} selected={mood === m} onToggle={() => setMood(mood === m ? null : m)}>
                      {capitalize(m)}
                    </Chip>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Travel pace</legend>
                <div role="radiogroup" aria-label="Travel pace" className="grid gap-3 sm:grid-cols-3">
                  {PACES.map((p) => (
                    <OptionCard
                      key={p.value}
                      selected={pace === p.value}
                      onSelect={() => setPace(pace === p.value ? null : p.value)}
                      title={p.label}
                      description={p.hint}
                    />
                  ))}
                </div>
              </fieldset>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Dream destination"
                icon={MapPin}
                value={dreamDestination}
                onChange={(e) => setDreamDestination(e.target.value)}
                placeholder="e.g. Ladakh, Kyoto, Lisbon"
                maxLength={150}
              />
              <Input
                label="Home city"
                icon={Home}
                value={homeCity}
                onChange={(e) => setHomeCity(e.target.value)}
                placeholder="e.g. Ahmedabad"
                maxLength={120}
                autoComplete="address-level2"
              />
            </div>
          )}
        </section>

        <div className="mt-10 flex items-center justify-between gap-3 border-t border-line pt-6">
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0 || saving}>
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back
          </Button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button variant="secondary" onClick={skip} disabled={saving}>
                Skip
              </Button>
            )}
            {isLast ? (
              <Button onClick={() => finish()} loading={saving}>
                Finish setup
              </Button>
            ) : (
              <Button onClick={next}>
                Continue <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
