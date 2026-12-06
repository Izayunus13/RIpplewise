import { ceilDiv } from './money';
import { addDays, DAY_MS, localDayDiff } from './time';
import type { EngineGoal, EngineGoalContribution, GoalPlan, Instant, Money } from './types';

export const MILESTONES = [25, 50, 75, 100] as const;

export type GoalDraft = Pick<EngineGoal, 'target' | 'saved' | 'deadline' | 'auto'> &
  Partial<Pick<EngineGoal, 'id' | 'createdAt' | 'completedAt'>>;

export interface GoalContext {
  now: Instant;
  today: Instant;
  tz: string;
  cycleLength: number; // days in the current cycle
  capacity: number; // per-day money free for this goal: (B − R_future − G_future of OTHER goals) / D_rem
  expected: number; // per-day living spend: blended rate, or capacity / 2 while there is < 3 days of data
  contributions: EngineGoalContribution[];
}

export function goalProgress(g: Pick<EngineGoal, 'target' | 'saved'>): number {
  return g.target > 0 ? Math.min(1, g.saved / g.target) : 1;
}

/** Whole local days the plan spans: today through the day before the deadline's day start (at least 1). */
export function daysToDeadline(deadline: Instant, now: Instant, tz: string): number {
  return Math.max(1, Math.ceil(localDayDiff(now, deadline, tz)));
}

/** Required saving per day for a deadline goal (ceil: never under-save). */
export function requiredPerDay(g: GoalDraft, now: Instant, tz: string): Money {
  return ceilDiv(Math.max(0, g.target - g.saved), daysToDeadline(g.deadline as Instant, now, tz));
}

/**
 * Pace = contributions over the last min(30, max(7, goal age)) days; falls back to the auto
 * contribution spread over the cycle. Feasibility compares the required per-day saving with
 * per-day capacity after usual spending: fits → on-track, fits only by spending less → tight, else not-realistic.
 */
export function goalPlan(g: GoalDraft, c: GoalContext): GoalPlan {
  const remaining = g.completedAt ? 0 : Math.max(0, g.target - g.saved);
  const progress = goalProgress(g);
  const span = Math.min(30, Math.max(7, localDayDiff(g.createdAt ?? c.now, c.now, c.tz)));
  const recent = c.contributions.filter((x) => x.goalId === g.id && x.at > c.now - span * DAY_MS);
  let pace = recent.reduce((a, x) => a + x.amount, 0) / span;
  if (pace === 0 && g.auto) pace = g.auto.amount / c.cycleLength;
  const base: GoalPlan = {
    goalId: g.id ?? 'draft',
    progress,
    remaining,
    perDay: 0,
    perWeek: 0,
    perMonth: 0,
    feasibility: 'no-deadline',
    projectedDate: remaining > 0 && pace > 0 ? addDays(c.today, Math.ceil(remaining / pace), c.tz) : undefined,
    nextMilestone: MILESTONES.find((m) => g.saved * 100 < m * g.target), // integer compare: exact at thresholds
  };
  if (remaining === 0) return { ...base, feasibility: 'done' };
  if (g.deadline === undefined) return base;

  const days = daysToDeadline(g.deadline, c.now, c.tz);
  const perDay = ceilDiv(remaining, days);
  const free = c.capacity - c.expected;
  const feasibility =
    g.deadline <= c.now || perDay > c.capacity ? 'not-realistic' : perDay <= free ? 'on-track' : 'tight';
  const fits = Math.floor(free);
  return {
    ...base,
    perDay,
    perWeek: Math.min(remaining, ceilDiv(remaining * 7, days)),
    perMonth: Math.min(remaining, ceilDiv(remaining * 487, days * 16)), // 30.4375-day average month
    feasibility,
    suggestion:
      feasibility !== 'on-track' && fits >= 1
        ? { perDay: fits, deadline: addDays(c.today, ceilDiv(remaining, fits), c.tz) }
        : undefined,
  };
}
