/**
 * Exact money helpers. Amounts are handled as integer paise (₹1 = 100 paise),
 * so additions never suffer floating-point drift (0.1 + 0.2 problems).
 * Integers up to 9e15 are exact in JS — far beyond any trip budget.
 */
export const toPaise = (rupees: string | number): number => Math.round(Number(rupees) * 100);

export const fromPaise = (paise: number): string => {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
};

/**
 * Splits `totalPaise` by percentages so the parts add up EXACTLY to the total
 * (the rounding remainder goes to the last part).
 */
export function splitByPercent<K extends string>(totalPaise: number, percents: Record<K, number>): Record<K, number> {
  const keys = Object.keys(percents) as K[];
  const out = {} as Record<K, number>;
  let used = 0;
  keys.forEach((k, i) => {
    out[k] = i === keys.length - 1 ? totalPaise - used : Math.floor((totalPaise * percents[k]) / 100);
    used += out[k];
  });
  return out;
}
