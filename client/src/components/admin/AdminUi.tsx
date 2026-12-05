import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import Button from '../ui/Button';
import type { PageMeta } from '../../types/destination';

export function AdminPageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </header>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full sm:w-72">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={100}
        className="h-10 w-full rounded-xl border border-line bg-white pr-3 pl-9 text-sm focus:border-primary focus:ring-4 focus:ring-primary-100 focus:outline-none"
      />
    </div>
  );
}

export function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 rounded-xl border border-line bg-white px-3 text-sm focus:border-primary focus:outline-none"
    >
      <option value="">{label}: all</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Pagination({ meta, onPage }: { meta: PageMeta | null; onPage: (page: number) => void }) {
  if (!meta || meta.totalPages <= 1) return meta ? <p className="mt-3 text-xs text-muted">{meta.total} total</p> : null;
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-2 text-sm">
      <span className="text-muted">
        {meta.total} total · page {meta.page} of {meta.totalPages}
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>
          <ChevronLeft className="h-4 w-4" aria-hidden /> Previous
        </Button>
        <Button size="sm" variant="secondary" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>
          Next <ChevronRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </nav>
  );
}

/** Horizontal-scrolling table wrapper so wide tables never break the page on mobile. */
export function TableShell({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-white shadow-soft">
      <table className="w-full min-w-[640px] text-left text-sm" aria-label={label}>
        {children}
      </table>
    </div>
  );
}

export const th = 'border-b border-line bg-lavender/60 px-4 py-2.5 text-xs font-semibold tracking-wide text-muted uppercase';
export const td = 'border-b border-line px-4 py-3 align-middle';

/**
 * Single-series vertical bars (one hue). Each bar has a hover/focus tooltip
 * with its exact value, and peak + total are printed so nothing depends on colour alone.
 */
export function ColumnChart({ data, label }: { data: { date: string; count: number }[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((s, d) => s + d.count, 0);
  return (
    <figure>
      <div className="flex h-36 items-end gap-[2px]" role="img" aria-label={`${label}: ${total} in the last ${data.length} days`}>
        {data.map((d) => (
          <div key={d.date} className="group relative flex h-full flex-1 items-end" tabIndex={0} aria-label={`${d.date}: ${d.count}`}>
            <div
              className="w-full rounded-t-[4px] bg-primary transition-opacity group-hover:opacity-80 group-focus:opacity-80"
              style={{ height: `${(d.count / max) * 100}%`, minHeight: d.count ? 2 : 0 }}
            />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md bg-ink px-2 py-1 text-[11px] whitespace-nowrap text-white group-hover:block group-focus:block">
              {new Date(d.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: {d.count}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 h-px bg-line" />
      <figcaption className="mt-2 flex justify-between text-xs text-muted">
        <span>{data[0] && new Date(data[0].date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
        <span>
          Total <strong className="text-ink">{total}</strong> · peak {max === 1 && total === 0 ? 0 : max}/day
        </span>
        <span>Today</span>
      </figcaption>
    </figure>
  );
}

/** Ranked horizontal bars, single hue, value printed beside each bar. */
export function BarList({ data, format = (k) => String(k) }: { data: { key: string | number; count: number }[]; format?: (k: string | number) => string }) {
  if (!data.length) return <p className="text-sm text-muted">No data yet.</p>;
  const max = Math.max(...data.map((d) => d.count));
  return (
    <ul className="space-y-2.5">
      {data.map((d) => (
        <li key={String(d.key)} className="text-sm">
          <div className="flex justify-between gap-2">
            <span className="truncate">{format(d.key)}</span>
            <span className="font-semibold">{d.count}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-primary-100">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(d.count / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
