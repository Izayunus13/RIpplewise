// Pure decision logic for the Functions (unit-tested in logic.test.ts; no Firebase imports).
import { dayKey, MILESTONES } from '../../src/engine';
import type { Cycle, EngineInput, Trigger } from '../../src/engine/types';
import { inQuietHours, localHM, nextDue } from '../../src/lib/data/schedule';

type Notify = { enabled: boolean; dailyTime: string; quietStart: string; quietEnd: string };

/** Engine triggers not yet stored as alerts. create() on the alert doc is the race-safe second guard. */
export const freshTriggers = (triggers: Trigger[], sent: string[] = []) => {
  const seen = new Set(sent);
  return triggers.filter((t) => !seen.has(t.key));
};

/** Milestones to record on the goal: every milestone up to the one reached, so the engine stops re-emitting it. */
export const milestonesUpTo = (m: number) => MILESTONES.filter((x) => x <= m);

/** Pushes need the master toggle on and the local time outside quiet hours. Alerts are stored regardless. */
export function pushAllowed(notify: Notify | undefined, tz: string, now: number): boolean {
  return !!notify?.enabled && !inQuietHours(localHM(now, tz), notify.quietStart, notify.quietEnd);
}

/** Daily logging reminder: past the reminder time, push allowed, nothing logged by hand today. */
export function dailyReminderDue(notify: Notify | undefined, tz: string, now: number, input: EngineInput): boolean {
  if (!notify || !pushAllowed(notify, tz, now) || localHM(now, tz) < notify.dailyTime) return false;
  const today = dayKey(now, tz);
  return !input.transactions.some((t) => t.source === 'manual' && dayKey(t.occurredAt, tz) === today);
}

/** Overdue occurrences of an active recurring item (capped so a long-dormant item cannot flood) and its next due date. */
export function dueOccurrences(r: EngineInput['recurring'][number], now: number, tz: string, max = 12): { dueAts: number[]; nextDueAt: number } {
  const dueAts: number[] = [];
  let next = r.nextDueAt;
  while (r.active && next <= now && dueAts.length < max) {
    dueAts.push(next);
    next = nextDue(r.rule, next, tz);
  }
  if (next <= now) next = nextDue(r.rule, now, tz); // skipped beyond the cap
  return { dueAts, nextDueAt: next };
}

/** This cycle's planned auto-contributions not yet made. Mirrors `pending` in src/engine/snapshot.ts. */
export function autoContributionsDue(input: EngineInput, cycle: Cycle): Array<{ goalId: string; amount: number }> {
  return input.goals.flatMap((g) => {
    if (!g.auto || g.completedAt) return [];
    const made = input.contributions
      .filter((c) => c.goalId === g.id && c.at >= cycle.start && c.at < cycle.end)
      .reduce((s, c) => s + c.amount, 0);
    const amount = Math.min(Math.max(0, g.auto.amount - made), Math.max(0, g.target - g.saved));
    return amount > 0 ? [{ goalId: g.id, amount }] : [];
  });
}

/** Profile writes that need a (re)schedule: onboarding finished and the zone/notify settings changed or no tick is set. */
export function needsReschedule(before: Record<string, unknown> | undefined, after: Record<string, unknown>): boolean {
  if (!(after.onboarding as { done?: boolean } | undefined)?.done || typeof after.timezone !== 'string') return false;
  if (after.nextTickAt === undefined) return true;
  return JSON.stringify([before?.timezone, before?.notify]) !== JSON.stringify([after.timezone, after.notify]);
}
