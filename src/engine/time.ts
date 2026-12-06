import { TZDate } from '@date-fns/tz';
import type { Cycle, EngineProfile, Instant } from './types';

export const DAY_MS = 86_400_000;

export interface LocalDate {
  y: number;
  m: number; // 1–12
  d: number;
}

export function localDate(t: Instant, tz: string): LocalDate {
  const z = new TZDate(t, tz);
  return { y: z.getFullYear(), m: z.getMonth() + 1, d: z.getDate() };
}

/** Local midnight of y-m-d in tz. Day overflow normalizes like Date (d = 32 → next month). */
export function midnight(y: number, m: number, d: number, tz: string): Instant {
  return new TZDate(y, m - 1, d, tz).getTime();
}

export function dayStart(t: Instant, tz: string): Instant {
  const { y, m, d } = localDate(t, tz);
  return midnight(y, m, d, tz);
}

export function addDays(t: Instant, n: number, tz: string): Instant {
  const { y, m, d } = localDate(t, tz);
  return midnight(y, m, d + n, tz);
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Pay day / due day 29–31 clamp to the month's last day. */
export function clampDay(y: number, m: number, day: number): number {
  return Math.min(day, daysInMonth(y, m));
}

/** Whole calendar days between the local days containing a and b. */
export function calendarDays(a: Instant, b: Instant, tz: string): number {
  const p = localDate(a, tz);
  const q = localDate(b, tz);
  return Math.round((Date.UTC(q.y, q.m - 1, q.d) - Date.UTC(p.y, p.m - 1, p.d)) / DAY_MS);
}

/** Elapsed fraction (0..1) of t's local day; 23/25-hour DST days count as one day. */
export function dayFraction(t: Instant, tz: string): number {
  const s = dayStart(t, tz);
  return (t - s) / (addDays(s, 1, tz) - s);
}

/** Fractional local days from a to b. */
export function localDayDiff(a: Instant, b: Instant, tz: string): number {
  return calendarDays(a, b, tz) + dayFraction(b, tz) - dayFraction(a, tz);
}

export function dayKey(t: Instant, tz: string): string {
  const { y, m, d } = localDate(t, tz);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** The pay-day cycle containing `now`: [local midnight of the last pay day, local midnight of the next). */
export function getCycle(profile: EngineProfile, now: Instant): Cycle {
  const tz = profile.timezone;
  const { y, m, d } = localDate(now, tz);
  const [sy, sm] = d >= clampDay(y, m, profile.payDay) ? [y, m] : m === 1 ? [y - 1, 12] : [y, m - 1];
  const [ey, em] = sm === 12 ? [sy + 1, 1] : [sy, sm + 1];
  const start = midnight(sy, sm, clampDay(sy, sm, profile.payDay), tz);
  const end = midnight(ey, em, clampDay(ey, em, profile.payDay), tz);
  const f = dayFraction(now, tz);
  return {
    id: dayKey(start, tz),
    start,
    end,
    elapsedDays: calendarDays(start, now, tz) + f,
    remainingDays: calendarDays(now, end, tz) - f,
  };
}
