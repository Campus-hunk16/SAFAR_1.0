import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, MapPinned, MessageSquareText, Plane, Star, Users } from 'lucide-react';
import Card, { CardHeader } from '../../components/ui/Card';
import StatCard from '../../components/ui/StatCard';
import Alert from '../../components/ui/Alert';
import FullPageLoader from '../../components/ui/FullPageLoader';
import { AdminPageHeader } from '../../components/admin/AdminUi';
import { adminApi, type AdminDashboard } from '../../services/adminService';
import { getErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/format';
import { describeAction } from './activityText';

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi.dashboard().then(setData).catch((e) => setError(getErrorMessage(e)));
  }, []);

  if (error) return <Alert variant="error">{error}</Alert>;
  if (!data) return <FullPageLoader label="Loading admin overview" />;
  const s = data.stats;

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Overview" description="Live figures from the SAFAR database." />
      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <StatCard icon={Users} label="Users" value={s.totalUsers} hint={`${s.newUsers7d} new · ${s.activeUsers7d} active this week · ${s.suspendedUsers} suspended`} />
        <StatCard icon={Plane} label="Trips" value={s.totalTrips} hint={`${s.newTrips7d} this week · ${s.itineraries} with AI itineraries`} />
        <StatCard icon={MapPinned} label="Destinations" value={s.totalDestinations} hint={`${s.publishedDestinations} published`} />
        <StatCard icon={MessageSquareText} label="Feedback" value={s.totalFeedback} hint={`${s.newFeedback} awaiting review`} />
        <StatCard icon={Star} label="Average rating" value={s.averageRating ?? '—'} hint="From feedback with a rating" />
        <StatCard icon={Bot} label="Shivi messages" value={s.shiviMessages7d} hint="Sent by travellers this week" />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Popular destinations" description="Favourites + planned trips" action={<Link className="text-sm text-primary hover:underline" to="/admin/destinations">Manage</Link>} />
          <ol className="space-y-2">
            {data.popularDestinations.map((d, i) => (
              <li key={d.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2">
                  <span className="w-5 text-muted">{i + 1}.</span>
                  <Link to={`/destinations/${d.slug}`} className="font-medium hover:text-primary">{d.name}</Link>
                </span>
                <span className="text-muted">{d.favorites} favourites · {d.trips} trips</span>
              </li>
            ))}
            {!data.popularDestinations.length && <p className="text-sm text-muted">No destinations yet.</p>}
          </ol>
        </Card>
        <Card>
          <CardHeader title="Newest travellers" action={<Link className="text-sm text-primary hover:underline" to="/admin/users">All users</Link>} />
          <ul className="space-y-2">
            {data.recentSignups.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{u.fullName}</span>
                  <span className="block truncate text-xs text-muted">{u.email}</span>
                </span>
                <span className="shrink-0 text-xs text-muted">{formatDate(u.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card>
        <CardHeader title="Recent admin activity" action={<Link className="text-sm text-primary hover:underline" to="/admin/activity">Full log</Link>} />
        {data.recentActivity.length === 0 ? (
          <p className="text-sm text-muted">No admin actions recorded yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.recentActivity.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <span>
                  <span className="font-medium">{a.adminName ?? 'Removed admin'}</span> {describeAction(a)}
                </span>
                <span className="text-xs text-muted">{new Date(a.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
