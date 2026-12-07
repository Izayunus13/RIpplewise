// Pure, timezone-aware scheduling helpers shared by the client (recurring nextDueAt) and Cloud Functions (tick).
import { TZDate } from '@date-fns/tz';
import { addDays, clampDay, localDate } from '../../engine';
import type { RecurringRule } from '../../engine/types';

function matches(rule: RecurringRule, t: number, tz: string): boolean {
  const { y, m, d } = localDate(t, tz);
  if (rule.freq === 'weekly') return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === rule.weekday;
  return d === clampDay(y, m, rule.day) && (rule.freq === 'monthly' || m === rule.month); // 29–31 clamp to month end
}

/** First local midnight matching `rule` strictly after the local day containing `after`. */
export function nextDue(rule: RecurringRule, after: number, tz: string): number {
  for (let i = 1; i <= 400; i++) {
    const c = addDays(after, i, tz);
    if (matches(rule, c, tz)) return c;
  }
  throw new Error(`No occurrence within 400 days for ${JSON.stringify(rule)}`);
}

/** HH:MM in the user's zone. */
export function localHM(t: number, tz: string): string {
  const d = new TZDate(t, tz);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Quiet window [start, end), wrapping past midnight when start > end. start === end means no quiet hours. */
export function inQuietHours(hm: string, start: string, end: string): boolean {
  if (start === end) return false;
  return start < end ? hm >= start && hm < end : hm >= start || hm < end;
}

/** Next instant strictly after `now` at local HH:MM (a wall time skipped by DST resolves to the shifted time). */
export function nextLocalTime(hm: string, now: number, tz: string): number {
  const [h, min] = hm.split(':').map(Number);
  const { y, m, d } = localDate(now, tz);
  for (let i = 0; i <= 2; i++) {
    const c = new TZDate(y, m - 1, d + i, h, min, tz).getTime();
    if (c > now) return c;
  }
  throw new Error('unreachable');
}

/**
 * When the scheduler should look at this user next (ARCHITECTURE §5.2). Recurring due dates and pay days are
 * local midnights, so the daily 00:05 pass covers them; the daily-reminder time is the only other moment.
 */
export function computeNextTickAt(p: { timezone: string; notify?: { enabled: boolean; dailyTime: string } }, now: number): number {
  const midnightPass = nextLocalTime('00:05', now, p.timezone);
  return p.notify?.enabled ? Math.min(midnightPass, nextLocalTime(p.notify.dailyTime, now, p.timezone)) : midnightPass;
}
