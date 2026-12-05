const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrPrecise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });

/**
 * ₹8,000 / ₹2,850.50 — amounts from the API arrive as strings (NUMERIC) or numbers.
 * Whole rupees show no decimals; any paise are always shown (never silently rounded).
 * `precise` forces two decimals even for whole amounts.
 */
export function formatINR(amount: number | string, precise = false): string {
  const n = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(n)) return '—';
  const hasPaise = Math.round(n * 100) % 100 !== 0;
  return (precise || hasPaise ? inrPrecise : inr).format(n);
}

export function formatDate(iso: string | Date, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Date(iso).toLocaleDateString('en-IN', opts);
}

/**
 * Formats a DATE-only value ('YYYY-MM-DD') without timezone shifts
 * (new Date('2030-01-05') would be UTC midnight and can show the previous day).
 */
export function formatDateOnly(ymd: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', opts);
}

/** "5 – 7 Jan 2030", "28 Dec – 2 Jan 2031", or null when there are no dates. */
export function formatDateRange(start: string | null, end: string | null): string | null {
  if (!start) return null;
  const withYear: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
  if (!end || end === start) return formatDateOnly(start, withYear);
  const [sy, sm] = start.split('-');
  const [ey, em] = end.split('-');
  if (sy === ey && sm === em) return `${Number(start.slice(8))} – ${formatDateOnly(end, withYear)}`;
  if (sy === ey) return `${formatDateOnly(start)} – ${formatDateOnly(end, withYear)}`;
  return `${formatDateOnly(start, withYear)} – ${formatDateOnly(end, withYear)}`;
}

/** Inclusive day count between two 'YYYY-MM-DD' dates (5 → 7 Jan = 3), computed in UTC. */
export function inclusiveDays(start: string, end: string): number {
  const toUtc = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(end) - toUtc(start)) / 86_400_000) + 1;
}

/** Today's local date as 'YYYY-MM-DD' (for date input minimums). */
export function todayYmd(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function firstName(fullName: string) {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

export function initials(fullName: string) {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}
