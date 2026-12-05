/**
 * Date-only helpers for 'YYYY-MM-DD' strings. All maths is done in UTC so the
 * server's timezone can never shift a trip date by a day.
 */
const toUtc = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const DAY = 86_400_000;

export function addDays(ymd: string, days: number): string {
  return fromUtc(toUtc(ymd) + days * DAY);
}

/** Inclusive number of days: 2030-01-05 → 2030-01-07 = 3. */
export function inclusiveDays(start: string, end: string): number {
  return Math.round((toUtc(end) - toUtc(start)) / DAY) + 1;
}

/** True for a real calendar date (rejects 2030-02-30). */
export function isRealDate(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  return fromUtc(toUtc(ymd)) === ymd;
}
