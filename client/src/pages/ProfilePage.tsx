import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, Building2, CalendarDays, Globe2, Heart, History, Home, KeyRound, LogOut, MapPin, Pencil, Plane, RefreshCw } from 'lucide-react';
import Avatar from '../components/Avatar';
import Card, { CardHeader } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Alert from '../components/ui/Alert';
import Modal from '../components/ui/Modal';
import Input, { PasswordInput } from '../components/ui/Input';
import Select from '../components/ui/Select';
import Textarea from '../components/ui/Textarea';
import Chip from '../components/ui/Chip';
import StatCard from '../components/ui/StatCard';
import FullPageLoader from '../components/ui/FullPageLoader';
import PasswordChecklist from '../components/PasswordChecklist';
import TripCard from '../components/trips/TripCard';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { fetchMe } from '../services/authService';
import { fetchDashboard, type DashboardData } from '../services/dashboardService';
import { changePassword, updatePreferences, updateProfile } from '../services/profileService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { AVATARS, AVATAR_META, type AvatarKey } from '../constants/avatars';
import { BUDGETS, INTERESTS, MOODS, PACES, PERSONALITIES, capitalize } from '../constants/travel';
import { formatDate } from '../utils/format';
import { isStrongPassword } from '../utils/validation';
import type { MeResponse } from '../types/auth';
import type { TripSummary } from '../types/trip';

export default function ProfilePage() {
  const { setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [dash, setDash] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [avatarOpen, setAvatarOpen] = useState(false);

  const load = useCallback(() => {
    setError(null);
    Promise.all([fetchMe(), fetchDashboard()])
      .then(([m, d]) => {
        setMe(m);
        setDash(d);
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, []);
  useEffect(load, [load]);

  /** Keep the page and the signed-in user (navbar avatar/name) in sync after saves. */
  const applyMe = (m: MeResponse) => {
    setMe(m);
    setUser(m.user);
  };

  if (error) {
    return (
      <div className="space-y-3">
        <Alert variant="error">{error}</Alert>
        <Button variant="secondary" onClick={load}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Try again
        </Button>
      </div>
    );
  }
  if (!me || !dash) return <FullPageLoader label="Loading your profile" />;

  const personality = PERSONALITIES.find((p) => p.value === me.profile.travelPersonality);

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col gap-5 rounded-[1.5rem] border border-line bg-white p-6 shadow-soft sm:flex-row sm:items-center">
        <div className="relative w-fit">
          <Avatar avatar={me.user.avatar} name={me.user.fullName} size="lg" />
          <button
            type="button"
            onClick={() => setAvatarOpen(true)}
            className="absolute -right-1 -bottom-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-ink text-white hover:bg-primary"
            aria-label="Change avatar"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">{me.user.fullName}</h1>
          <p className="text-sm text-muted">{me.user.email}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
            {personality && (
              <Badge>
                <personality.icon className="h-3.5 w-3.5" aria-hidden /> {personality.label}
              </Badge>
            )}
            {me.profile.homeCity && (
              <span className="flex items-center gap-1">
                <Home className="h-3.5 w-3.5" aria-hidden /> {me.profile.homeCity}
              </span>
            )}
            {me.profile.dreamDestination && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden /> Dreaming of {me.profile.dreamDestination}
              </span>
            )}
            <span className="flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden /> Member since {formatDate(me.user.createdAt, { month: 'short', year: 'numeric' })}
            </span>
          </div>
        </div>
        <Button
          variant="secondary"
          onClick={async () => {
            await logout();
            toast.success('You have been logged out. Safe travels!');
            navigate('/login', { replace: true });
          }}
        >
          <LogOut className="h-4 w-4" aria-hidden /> Log out
        </Button>
      </section>

      {/* Stats */}
      <section aria-label="Travel statistics" className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard icon={Plane} label="Trips" value={dash.stats.totalTrips} hint={`${dash.stats.upcomingTrips} upcoming`} />
        <StatCard icon={Building2} label="Cities" value={dash.stats.citiesExplored} hint="Explored" />
        <StatCard icon={Globe2} label="Countries" value={dash.stats.countriesExplored} hint="Explored" />
        <StatCard icon={Heart} label="Favourites" value={dash.stats.favoriteDestinations} hint="Destinations" />
        <StatCard icon={Bookmark} label="Saved" value={dash.stats.savedTrips} hint="Trips" />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <DetailsForm me={me} onSaved={applyMe} />
        <PreferencesForm me={me} onSaved={applyMe} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <PasswordForm />
        <Card>
          <CardHeader title="Your trips" description="Upcoming, recent and saved." />
          <div className="space-y-5">
            <TripGroup icon={Plane} title="Upcoming" trips={dash.upcomingTrips} empty="No upcoming trips." />
            <TripGroup icon={History} title="Recent" trips={dash.recentTrips} empty="No completed trips yet." />
            <TripGroup icon={Bookmark} title="Saved" trips={dash.savedTrips} empty="Bookmark a trip from its page to see it here." />
          </div>
          <Link to="/trips" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
            See all trips →
          </Link>
        </Card>
      </div>

      <AvatarPicker
        open={avatarOpen}
        current={me.user.avatar}
        name={me.user.fullName}
        onClose={() => setAvatarOpen(false)}
        onPick={async (avatar) => {
          try {
            applyMe(await updateProfile({ avatar }));
            setAvatarOpen(false);
            toast.success('Avatar updated');
          } catch (err) {
            toast.error(getErrorMessage(err));
          }
        }}
      />
    </div>
  );
}

function TripGroup({ icon: Icon, title, trips, empty }: { icon: typeof Plane; title: string; trips: TripSummary[]; empty: string }) {
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
        <Icon className="h-4 w-4 text-primary" aria-hidden /> {title}
      </h3>
      {trips.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <div className="space-y-2">
          {trips.map((t) => (
            <Link key={t.id} to={`/trips/${t.id}`} className="block rounded-xl">
              <TripCard trip={t} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function AvatarPicker({
  open,
  current,
  name,
  onClose,
  onPick,
}: {
  open: boolean;
  current: AvatarKey | null;
  name: string;
  onClose: () => void;
  onPick: (avatar: AvatarKey | null) => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const pick = async (a: AvatarKey | null) => {
    setBusy(a ?? 'initials');
    await onPick(a);
    setBusy(null);
  };
  return (
    <Modal open={open} onClose={onClose} title="Choose your avatar" description="Pick an illustration, or use your initials.">
      <div role="radiogroup" aria-label="Avatars" className="grid grid-cols-4 gap-3 sm:grid-cols-6">
        <button
          type="button"
          role="radio"
          aria-checked={current === null}
          aria-label="Initials"
          disabled={!!busy}
          onClick={() => pick(null)}
          className={`flex justify-center rounded-2xl p-2 transition ${current === null ? 'bg-primary-100 ring-2 ring-primary' : 'hover:bg-primary-50'}`}
        >
          <Avatar avatar={null} name={name} size="md" />
        </button>
        {AVATARS.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={current === a}
            aria-label={AVATAR_META[a].label}
            title={AVATAR_META[a].label}
            disabled={!!busy}
            onClick={() => pick(a)}
            className={`flex justify-center rounded-2xl p-2 transition disabled:opacity-60 ${current === a ? 'bg-primary-100 ring-2 ring-primary' : 'hover:bg-primary-50'}`}
          >
            <Avatar avatar={a} name={name} size="md" />
          </button>
        ))}
      </div>
    </Modal>
  );
}

function DetailsForm({ me, onSaved }: { me: MeResponse; onSaved: (m: MeResponse) => void }) {
  const toast = useToast();
  const [v, setV] = useState({
    fullName: me.user.fullName,
    homeCity: me.profile.homeCity ?? '',
    dreamDestination: me.profile.dreamDestination ?? '',
    bio: me.profile.bio ?? '',
    travelPersonality: me.profile.travelPersonality ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (v.fullName.trim().length < 2) return setErrors({ fullName: 'Please enter your name' });
    setErrors({});
    setSaving(true);
    try {
      onSaved(
        await updateProfile({
          fullName: v.fullName.trim(),
          homeCity: v.homeCity,
          dreamDestination: v.dreamDestination,
          bio: v.bio,
          travelPersonality: (v.travelPersonality || null) as MeResponse['profile']['travelPersonality'],
        }),
      );
      toast.success('Profile saved');
    } catch (err) {
      const fe = getFieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      else toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Personal details" />
      <form onSubmit={submit} noValidate className="space-y-4">
        <Input label="Full name" value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} error={errors.fullName} maxLength={120} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Home city" value={v.homeCity} onChange={(e) => setV({ ...v, homeCity: e.target.value })} error={errors.homeCity} maxLength={120} />
          <Input label="Dream destination" value={v.dreamDestination} onChange={(e) => setV({ ...v, dreamDestination: e.target.value })} error={errors.dreamDestination} maxLength={150} />
        </div>
        <Select
          label="Travel personality"
          value={v.travelPersonality}
          onChange={(e) => setV({ ...v, travelPersonality: e.target.value })}
          placeholder="Not set"
          options={PERSONALITIES.map((p) => ({ value: p.value, label: `${p.label} — ${p.traits.join(', ')}` }))}
        />
        <Textarea label="About me" value={v.bio} onChange={(e) => setV({ ...v, bio: e.target.value })} error={errors.bio} maxLength={500} rows={3} placeholder="A line or two about how you like to travel" />
        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            Save details
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PreferencesForm({ me, onSaved }: { me: MeResponse; onSaved: (m: MeResponse) => void }) {
  const toast = useToast();
  const [interests, setInterests] = useState<string[]>(me.preferences.interests);
  const [budget, setBudget] = useState(me.preferences.preferredBudget ?? '');
  const [mood, setMood] = useState(me.preferences.travelMood ?? '');
  const [pace, setPace] = useState(me.preferences.travelPace ?? '');
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      onSaved(
        await updatePreferences({
          interests,
          preferredBudget: (budget || null) as MeResponse['preferences']['preferredBudget'],
          travelMood: mood || null,
          travelPace: (pace || null) as MeResponse['preferences']['travelPace'],
        }),
      );
      toast.success('Preferences saved — recommendations will update');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Travel preferences" description="Used for recommendations, itineraries and Shivi." />
      <form onSubmit={submit} className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Interests</legend>
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((i) => (
              <Chip key={i} selected={interests.includes(i)} onToggle={() => setInterests((l) => (l.includes(i) ? l.filter((x) => x !== i) : [...l, i]))}>
                {capitalize(i)}
              </Chip>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-3">
          <Select label="Usual budget" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Not set" options={BUDGETS.map((b) => ({ value: b.value, label: b.label }))} />
          <Select label="Mood" value={mood} onChange={(e) => setMood(e.target.value)} placeholder="Not set" options={MOODS.map((m) => ({ value: m, label: capitalize(m) }))} />
          <Select label="Pace" value={pace} onChange={(e) => setPace(e.target.value)} placeholder="Not set" options={PACES.map((p) => ({ value: p.value, label: p.label }))} />
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            Save preferences
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PasswordForm() {
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found: Record<string, string> = {};
    if (!current) found.currentPassword = 'Enter your current password';
    if (!isStrongPassword(next)) found.newPassword = 'Password does not meet the requirements';
    if (confirm !== next) found.confirm = 'Passwords do not match';
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      toast.success(await changePassword(current, next));
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (err) {
      const fe = getFieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      else toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Change password" description="You'll stay signed in here; other devices will be signed out." />
      <form onSubmit={submit} noValidate className="space-y-4">
        <PasswordInput label="Current password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.currentPassword} required />
        <div className="space-y-2">
          <PasswordInput label="New password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} error={errors.newPassword} required />
          <PasswordChecklist password={next} />
        </div>
        <PasswordInput label="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} required />
        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            <KeyRound className="h-4 w-4" aria-hidden /> Update password
          </Button>
        </div>
      </form>
    </Card>
  );
}
