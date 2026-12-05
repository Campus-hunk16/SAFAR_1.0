import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import Card, { CardHeader } from '../../components/ui/Card';
import Alert from '../../components/ui/Alert';
import FullPageLoader from '../../components/ui/FullPageLoader';
import { AdminPageHeader } from '../../components/admin/AdminUi';
import { adminApi, type AdminSettings } from '../../services/adminService';
import { getErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/format';

const LIMIT_LABELS: Record<string, string> = {
  apiRequestsPer15MinPerIp: 'API requests per 15 min (per IP)',
  credentialAttemptsPer15MinPerIp: 'Login / sign-up / password attempts per 15 min (per IP)',
  aiGenerationsPerHourPerUser: 'AI itinerary & packing generations per hour (per user)',
  shiviMessagesPer15MinPerUser: 'Shivi messages per 15 min (per user)',
  feedbackPerHourPerUser: 'Feedback messages per hour (per user)',
  communityPostsPerHourPerUser: 'Community posts, comments, circles & reports per hour (per user)',
};

/**
 * Read-only by design: changing secrets, models or limits is done in server/.env
 * and code, never through the browser.
 */
export default function AdminSettingsPage() {
  const [s, setS] = useState<AdminSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    adminApi.settings().then(setS).catch((e) => setError(getErrorMessage(e)));
  }, []);
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!s) return <FullPageLoader label="Loading settings" />;

  const Status = ({ ok, text }: { ok: boolean; text: string }) => (
    <span className={`inline-flex items-center gap-1.5 ${ok ? 'text-emerald-700' : 'text-amber-700'}`}>
      {ok ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <XCircle className="h-4 w-4" aria-hidden />} {text}
    </span>
  );

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Settings" description="System configuration (read-only). Secrets are never shown here." />
      <Alert variant="info">To change the AI model, rate limits or secrets, edit <code>server/.env</code> or the server code and restart the API.</Alert>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Services" />
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Environment</dt><dd className="font-medium">{s.environment}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Database</dt><dd><Status ok={s.database.connected} text={`PostgreSQL ${s.database.postgresVersion}`} /></dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Gemini AI</dt><dd><Status ok={s.ai.configured} text={s.ai.configured ? 'Configured' : 'Missing API key'} /></dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">AI model</dt><dd className="font-medium">{s.ai.model}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Fallback model</dt><dd className="font-medium">{s.ai.fallbackModel}</dd></div>
          </dl>
        </Card>
        <Card>
          <CardHeader title="Rate limits" />
          <dl className="space-y-3 text-sm">
            {Object.entries(s.limits).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{LIMIT_LABELS[k] ?? k}</dt><dd className="font-medium">{v}</dd></div>
            ))}
          </dl>
        </Card>
        <Card>
          <CardHeader title="Security" />
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Access token lifetime</dt><dd className="font-medium">{s.security.accessTokenMinutes} minutes</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Session (refresh) lifetime</dt><dd className="font-medium">{s.security.refreshTokenDays} days</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Allowed web origin</dt><dd className="font-medium">{s.security.corsOrigin}</dd></div>
            <div><dt className="text-muted">Password reset</dt><dd className="mt-0.5">{s.security.passwordReset}</dd></div>
          </dl>
        </Card>
        <Card>
          <CardHeader title="Database migrations" />
          <ul className="space-y-2 text-sm">
            {s.database.migrations.map((m) => (
              <li key={m.filename} className="flex justify-between gap-3">
                <code className="truncate">{m.filename}</code>
                <span className="shrink-0 text-muted">{formatDate(m.applied_at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
