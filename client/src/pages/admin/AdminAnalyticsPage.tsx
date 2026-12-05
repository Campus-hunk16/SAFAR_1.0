import { useEffect, useState } from 'react';
import Card, { CardHeader } from '../../components/ui/Card';
import Alert from '../../components/ui/Alert';
import FullPageLoader from '../../components/ui/FullPageLoader';
import { AdminPageHeader, BarList, ColumnChart } from '../../components/admin/AdminUi';
import { adminApi, type AdminAnalytics } from '../../services/adminService';
import { getErrorMessage } from '../../services/api';
import { PERSONALITIES } from '../../constants/travel';

const personalityLabel = (k: string | number) => PERSONALITIES.find((p) => p.value === k)?.label ?? 'Not set';

export default function AdminAnalyticsPage() {
  const [data, setData] = useState<AdminAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi.analytics().then(setData).catch((e) => setError(getErrorMessage(e)));
  }, []);

  if (error) return <Alert variant="error">{error}</Alert>;
  if (!data) return <FullPageLoader label="Loading analytics" />;

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Analytics" description="Last 30 days. Hover or focus a bar for the exact value." />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="New travellers" />
          <ColumnChart data={data.signupsByDay} label="New travellers per day" />
        </Card>
        <Card>
          <CardHeader title="Trips created" />
          <ColumnChart data={data.tripsByDay} label="Trips created per day" />
        </Card>
        <Card>
          <CardHeader title="Messages to Shivi" />
          <ColumnChart data={data.shiviMessagesByDay} label="Messages to Shivi per day" />
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Most planned destinations" />
          <BarList data={data.topDestinations} />
        </Card>
        <Card>
          <CardHeader title="Travel personalities" />
          <BarList data={data.personalities} format={personalityLabel} />
        </Card>
        <Card>
          <CardHeader title="Trip budgets" />
          <BarList data={data.tripBudgets} />
        </Card>
        <Card>
          <CardHeader title="Feedback" description="By type, and ratings 1–5" />
          <BarList data={data.feedbackByType} format={(k) => String(k).charAt(0).toUpperCase() + String(k).slice(1)} />
          <div className="mt-5">
            <BarList data={data.ratings} format={(k) => `${k} ★`} />
          </div>
        </Card>
      </div>
    </div>
  );
}
