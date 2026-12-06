import { addDays, dayKey, dayStart, localDayDiff } from './time';
import type { Cycle, EngineTransaction, Instant, Rate } from './types';

const ALPHA = 0.3;
const WINDOW = 14;
const HISTORY = 60;

/** Linear-interpolated percentile of an ascending array. */
export function percentile(sorted: number[], p: number): number {
  const i = p * (sorted.length - 1);
  const lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.ceil(i)] - sorted[lo]) * (i - lo);
}

/**
 * Daily discretionary burn rate (master prompt §4.4).
 * Discretionary = manual expenses (recurring excluded). Excluded from the rate only (still in the balance):
 * one-time flags, and single transactions above the p95 of daily spend over spending days in the last 60 days.
 */
export function computeRate(transactions: EngineTransaction[], cycle: Cycle, now: Instant, tz: string): Rate {
  const manual = transactions.filter((t) => t.kind === 'expense' && t.source === 'manual');
  if (manual.length === 0) return { recent: 0, cycle: 0, blended: 0, sigma: 0, daysOfData: 0 };

  const today = dayStart(now, tz);
  const tomorrow = addDays(today, 1, tz);
  const first = dayStart(Math.min(...manual.map((t) => t.occurredAt)), tz);
  const eligible = manual.filter((t) => !t.oneTime && t.occurredAt >= addDays(today, -HISTORY, tz) && t.occurredAt < tomorrow);

  const totals = new Map<string, number>();
  for (const t of eligible) totals.set(dayKey(t.occurredAt, tz), (totals.get(dayKey(t.occurredAt, tz)) ?? 0) + t.amount);
  const spendingDays = [...totals.values()].sort((a, b) => a - b);
  const p95 = spendingDays.length >= 2 ? percentile(spendingDays, 0.95) : Infinity;

  const daily = new Map<string, number>();
  for (const t of eligible) {
    if (t.amount > p95) continue;
    daily.set(dayKey(t.occurredAt, tz), (daily.get(dayKey(t.occurredAt, tz)) ?? 0) + t.amount);
  }

  // last 14 complete local days, only from the first day with data
  const series: number[] = [];
  for (let k = WINDOW; k >= 1; k--) {
    const day = addDays(today, -k, tz);
    if (day >= first) series.push(daily.get(dayKey(day, tz)) ?? 0);
  }

  const from = Math.max(cycle.start, first);
  let cycleSpend = 0;
  for (const [key, v] of daily) if (key >= dayKey(from, tz)) cycleSpend += v;
  const cycleRate = cycleSpend / Math.max(1, localDayDiff(from, now, tz)); // ≥ 1 day: no hour-one blow-ups after pay day

  const daysOfData = Math.max(0, localDayDiff(first, now, tz));
  let recent = cycleRate;
  let sigma = 0;
  if (series.length > 0) {
    recent = series.reduce((e, x) => ALPHA * x + (1 - ALPHA) * e);
    const mean = series.reduce((a, b) => a + b) / series.length;
    sigma = Math.sqrt(series.reduce((a, x) => a + (x - mean) ** 2, 0) / series.length);
  }
  const w = Math.min(1, daysOfData / WINDOW);
  return { recent, cycle: cycleRate, blended: w * recent + (1 - w) * cycleRate, sigma, daysOfData };
}
