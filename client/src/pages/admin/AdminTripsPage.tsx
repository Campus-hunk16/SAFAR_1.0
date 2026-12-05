import { Sparkles } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';
import { AdminPageHeader, FilterSelect, Pagination, SearchBox, TableShell, td, th } from '../../components/admin/AdminUi';
import { useAdminList } from '../../hooks/useAdminList';
import { adminApi } from '../../services/adminService';
import { formatDateRange, formatINR } from '../../utils/format';

const TONE = { upcoming: 'primary', ongoing: 'success', completed: 'neutral' } as const;

/** Read-only: trips belong to travellers; admins can review but not edit them. */
export default function AdminTripsPage() {
  const list = useAdminList(adminApi.trips);
  return (
    <div>
      <AdminPageHeader title="Trips" description="All planned trips (read-only — trips belong to their travellers)." />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={list.search} onChange={list.setSearch} placeholder="Search destination or traveller" />
        <FilterSelect
          label="Status"
          value={list.filters.status ?? ''}
          onChange={(v) => list.setFilter('status', v)}
          options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'ongoing', label: 'Ongoing' }, { value: 'completed', label: 'Completed' }]}
        />
      </div>
      {list.error && <Alert variant="error">{list.error}</Alert>}
      {!list.items ? (
        <Spinner />
      ) : (
        <>
          <TableShell label="Trips">
            <thead>
              <tr>
                <th className={th}>Trip</th>
                <th className={th}>Traveller</th>
                <th className={th}>Dates</th>
                <th className={th}>Budget</th>
                <th className={th}>Status</th>
                <th className={th}>Plan</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((t) => (
                <tr key={t.id}>
                  <td className={td}>
                    <span className="block font-medium">{t.title || t.destinationName}</span>
                    {t.title && <span className="block text-xs text-muted">{t.destinationName}</span>}
                  </td>
                  <td className={td}>
                    <span className="block">{t.userName}</span>
                    <span className="block text-xs text-muted">{t.userEmail}</span>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{formatDateRange(t.startDate, t.endDate) ?? `${t.durationDays} days, dates not set`}</td>
                  <td className={td}>{formatINR(t.totalBudget)}</td>
                  <td className={td}><Badge tone={TONE[t.status]}>{t.status.charAt(0).toUpperCase() + t.status.slice(1)}</Badge></td>
                  <td className={`${td} text-xs text-muted`}>
                    {t.hasItinerary ? <span className="inline-flex items-center gap-1 text-primary"><Sparkles className="h-3.5 w-3.5" aria-hidden /> AI itinerary</span> : 'No itinerary'}
                    {t.expenseCount > 0 && <span className="block">{t.expenseCount} expenses</span>}
                  </td>
                </tr>
              ))}
              {!list.items.length && <tr><td className={`${td} text-muted`} colSpan={6}>No trips match.</td></tr>}
            </tbody>
          </TableShell>
          <Pagination meta={list.meta} onPage={list.setPage} />
        </>
      )}
    </div>
  );
}
