import { goalPlan, MILESTONES, type GoalContext } from './goals';
import { computeRate } from './rate';
import { addDays, calendarDays, clampDay, dayFraction, dayKey, dayStart, getCycle, localDate } from './time';
import type {
  AffordResult,
  CategoryStatus,
  EngineInput,
  GoalPlan,
  Instant,
  Level,
  Money,
  Mood,
  RecurringRule,
  RunOut,
  Snapshot,
  Trigger,
  TriggerKind,
} from './types';

const HORIZON_DAYS = 60; // run-out simulation continues this far past pay day (master prompt §4.5)
const MIN_DATA_DAYS = 3;

interface Day {
  t: Instant; // local day start
  y: number;
  m: number;
  d: number;
}

function matches(rule: RecurringRule, day: Day): boolean {
  if (rule.freq === 'weekly') return new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay() === rule.weekday;
  return day.d === clampDay(day.y, day.m, rule.day) && (rule.freq === 'monthly' || day.m === rule.month);
}

interface Analysis {
  snapshot: Snapshot;
  goalContext(ownPending: Money): GoalContext;
}

function analyze(input: EngineInput, now: Instant): Analysis {
  const { profile } = input;
  const tz = profile.timezone;
  const cycle = getCycle(profile, now);
  const today = dayStart(now, tz);
  const tomorrow = addDays(today, 1, tz);
  const inCycle = (t: Instant) => t >= cycle.start && t < cycle.end;

  // --- I, S, today's spending, per-category spend
  let extraIncome = 0;
  let spent = 0;
  let spentToday = 0; // manual expenses today (what safe-to-spend is measured against)
  let paceToday = 0; // same without one-time purchases (what the burn rate is measured against)
  const byCategory = new Map<string, Money>();
  for (const t of input.transactions) {
    if (!inCycle(t.occurredAt)) continue;
    if (t.kind === 'income') {
      extraIncome += t.amount;
      continue;
    }
    spent += t.amount;
    byCategory.set(t.categoryId, (byCategory.get(t.categoryId) ?? 0) + t.amount);
    if (t.source === 'manual' && t.occurredAt >= today && t.occurredAt < tomorrow) {
      spentToday += t.amount;
      if (!t.oneTime) paceToday += t.amount;
    }
  }

  // --- C: contributions made this cycle leave the spendable balance; G_future: this cycle's plan not yet contributed
  const savedBy = new Map<string, Money>();
  let saved = 0;
  for (const c of input.contributions) {
    if (!inCycle(c.at)) continue;
    saved += c.amount;
    savedBy.set(c.goalId, (savedBy.get(c.goalId) ?? 0) + c.amount);
  }
  const pending = new Map<string, Money>();
  for (const g of input.goals) {
    if (!g.auto || g.completedAt) continue;
    const left = Math.min(Math.max(0, g.auto.amount - (savedBy.get(g.id) ?? 0)), Math.max(0, g.target - g.saved));
    if (left > 0) pending.set(g.id, left);
  }
  let goalsFuture = 0;
  for (const v of pending.values()) goalsFuture += v;

  const income = profile.income + extraIncome;
  const balance = income - spent - saved;

  // --- Recurring: overdue/today (unlogged) + each future local day up to the simulation horizon
  const horizon = addDays(cycle.end, HORIZON_DAYS, tz);
  const days: Day[] = [];
  for (let t = tomorrow; t < horizon; t = addDays(t, 1, tz)) days.push({ t, ...localDate(t, tz) });
  const dueOn = new Array<Money>(days.length).fill(0);
  let dueNow = 0;
  const dueTomorrow: Array<{ id: string; amount: Money }> = [];
  for (const r of input.recurring) {
    if (!r.active) continue;
    const first = dayStart(r.nextDueAt, tz);
    if (first <= today && r.nextDueAt >= cycle.start) dueNow += r.amount;
    days.forEach((day, i) => {
      if (day.t === first || (day.t > first && matches(r.rule, day))) {
        dueOn[i] += r.amount;
        if (i === 0) dueTomorrow.push({ id: r.id, amount: r.amount });
      }
    });
  }
  let recurringFuture = dueNow;
  days.forEach((day, i) => {
    if (day.t < cycle.end) recurringFuture += dueOn[i];
  });

  // --- Safe to spend: start-of-day money left for the cycle over whole days left including today (stable within a day)
  const wholeDays = Math.max(1, calendarDays(now, cycle.end, tz));
  const available = balance + spentToday - recurringFuture - goalsFuture;
  const safeToday = Math.max(0, Math.floor(available / wholeDays));
  const safeRemainingToday = Math.max(0, safeToday - spentToday);

  // --- Run-out: day-by-day simulation (master prompt §4.5)
  const rate = computeRate(input.transactions, cycle, now, tz);
  const restOfToday = 1 - dayFraction(now, tz);
  const runsOutAt = (perDay: number): Instant | undefined => {
    let b = balance - goalsFuture - dueNow - Math.max(0, perDay - paceToday) * restOfToday;
    if (b < 0) return today;
    for (let i = 0; i < days.length; i++) {
      b -= perDay + dueOn[i];
      if (b < 0) return days[i].t;
    }
    return undefined;
  };
  const runsOut = (date: Instant, earliest: Instant, latest: Instant): RunOut => ({
    status: 'runs-out',
    date,
    earliest,
    latest,
    daysLeft: calendarDays(today, date, tz),
  });
  let runOut: RunOut;
  if (rate.daysOfData < MIN_DATA_DAYS) {
    // No pace yet; only report a run-out that happens even if nothing more is spent.
    const certain = runsOutAt(0);
    runOut = certain !== undefined && certain < cycle.end ? runsOut(certain, certain, certain) : { status: 'insufficient-data', daysOfData: rate.daysOfData };
  } else {
    const date = runsOutAt(rate.blended);
    runOut =
      date === undefined || date >= cycle.end
        ? { status: 'lasts' }
        : runsOut(date, runsOutAt(rate.blended + rate.sigma) ?? date, runsOutAt(Math.max(0, rate.blended - rate.sigma)) ?? days[days.length - 1].t);
  }

  // --- Categories (integer threshold compares: exact at 50/80/100 %)
  const budgets = new Map(input.budgets.map((b) => [b.categoryId, b.amount]));
  const categories: CategoryStatus[] = [...new Set([...budgets.keys(), ...byCategory.keys()])].map((categoryId) => {
    const s = byCategory.get(categoryId) ?? 0;
    const budget = budgets.get(categoryId);
    if (budget === undefined || budget <= 0) return { categoryId, spent: s, budget };
    const level: Level | undefined = s >= budget ? 'alert' : s * 10 >= budget * 8 ? 'caution' : s * 2 >= budget ? 'info' : undefined;
    return { categoryId, spent: s, budget, ratio: s / budget, level };
  });

  // --- Goals
  const cycleLength = calendarDays(cycle.start, cycle.end, tz);
  const goalContext = (ownPending: Money): GoalContext => {
    const capacity = (available + ownPending) / wholeDays; // this goal's own planned contribution counts as free for it
    return {
      now,
      today,
      tz,
      cycleLength,
      capacity,
      expected: rate.daysOfData < MIN_DATA_DAYS ? capacity / 2 : rate.blended,
      contributions: input.contributions,
    };
  };
  const goals: GoalPlan[] = input.goals.map((g) => goalPlan(g, goalContext(pending.get(g.id) ?? 0)));

  // --- Triggers (master prompt §4.7): all currently true; consumers drop keys already in sentAlertKeys
  const triggers: Trigger[] = [];
  const add = (kind: TriggerKind, level: Level, vars: Trigger['vars'], subjectId?: string, suffix?: string) =>
    triggers.push({ key: [cycle.id, kind, level, subjectId, suffix].filter((x) => x !== undefined).join(':'), kind, level, subjectId, vars });

  for (const c of categories) {
    if (c.level) add('category', c.level, { percent: Math.floor((c.spent * 100) / (c.budget as Money)), spent: c.spent, budget: c.budget as Money }, c.categoryId);
  }
  if (spent > income) add('over-income', 'urgent', { over: spent - income, spent, income });
  else if (income > 0 && spent * 10 >= income * 8) add('income-80', 'caution', { percent: Math.floor((spent * 100) / income), spent, income });
  if (runOut.status === 'runs-out') add('pace', runOut.daysLeft < 3 ? 'urgent' : 'caution', { date: runOut.date, daysLeft: runOut.daysLeft });
  input.goals.forEach((g, i) => {
    const p = goals[i];
    if (g.deadline !== undefined && p.remaining > 0) {
      const late = p.projectedDate !== undefined ? p.projectedDate > g.deadline : p.feasibility === 'not-realistic';
      if (late) add('goal-at-risk', 'caution', { deadline: g.deadline, perDay: p.perDay, ...(p.projectedDate !== undefined && { projectedDate: p.projectedDate }) }, g.id);
    }
    const milestone = g.target > 0 ? [...MILESTONES].reverse().find((m) => g.saved * 100 >= m * g.target) : undefined;
    if (milestone && !g.milestonesHit.includes(milestone)) add('milestone', 'info', { milestone }, g.id, String(milestone));
  });
  for (const r of dueTomorrow) add('recurring-due', 'reminder', { amount: r.amount, dueAt: days[0].t }, r.id, dayKey(days[0].t, tz));

  const has = (kind: TriggerKind, level?: Level) => triggers.some((t) => t.kind === kind && (!level || t.level === level));
  const mood: Mood =
    balance < 0 || has('over-income') || has('pace', 'urgent')
      ? 'alarmed'
      : has('pace') || has('income-80') || has('goal-at-risk') || has('category', 'caution') || has('category', 'alert')
        ? 'worried'
        : has('milestone')
          ? 'celebrating'
          : 'calm';

  return {
    snapshot: {
      now,
      currency: profile.currency,
      cycle,
      income,
      spent,
      saved,
      balance,
      recurringFuture,
      goalsFuture,
      rate,
      runOut,
      spentToday,
      safeToday,
      safeRemainingToday,
      categories,
      goals,
      triggers,
      mood,
    },
    goalContext,
  };
}

/** Everything the dashboard, the AI tools and the scheduled tick need, for one user at one instant. */
export function computeSnapshot(input: EngineInput, now: Instant): Snapshot {
  return analyze(input, now).snapshot;
}

/** Would a purchase of `amount` right now fit today's safe-to-spend, and where would it leave the run-out date? */
export function canAfford(input: EngineInput, amount: Money, now: Instant): AffordResult {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new RangeError('amount must be a positive integer of minor units');
  const before = computeSnapshot(input, now);
  const purchase = { id: '__afford', kind: 'expense', amount, categoryId: '__afford', occurredAt: now, oneTime: true, source: 'manual' } as const;
  const after = computeSnapshot({ ...input, transactions: [...input.transactions, purchase] }, now);
  return {
    ok: amount <= before.safeRemainingToday,
    amount,
    safeRemainingAfter: Math.max(0, before.safeRemainingToday - amount),
    shortfall: Math.max(0, amount - before.safeRemainingToday),
    runOutAfter: after.runOut,
  };
}

/** Plan for a goal that does not exist yet (existing goals' planned contributions stay reserved). */
export function planSavingsGoal(draft: { target: Money; saved: Money; deadline?: Instant }, input: EngineInput, now: Instant): GoalPlan {
  if (!Number.isSafeInteger(draft.target) || draft.target <= 0) throw new RangeError('target must be a positive integer of minor units');
  if (!Number.isSafeInteger(draft.saved) || draft.saved < 0) throw new RangeError('saved must be a non-negative integer of minor units');
  const ctx = analyze(input, now).goalContext(0);
  return goalPlan({ target: draft.target, saved: draft.saved, deadline: draft.deadline, createdAt: now }, ctx);
}
