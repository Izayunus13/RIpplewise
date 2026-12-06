// Engine contract: pure data in, pure data out. Shared by the browser, the Next server (AI tools) and Cloud Functions.
// Money = integer minor units. Instants = epoch ms (UTC). Local-day math uses profile.timezone (IANA).
// Implementations may ADD fields; never rename or remove one without updating every consumer.

export type Money = number;
export type Instant = number;

export type Mood = 'calm' | 'worried' | 'alarmed' | 'celebrating';
export type Level = 'info' | 'caution' | 'alert' | 'urgent' | 'reminder';

export interface EngineProfile {
  income: Money; // per cycle
  payDay: number; // 1–31; 29–31 clamp to the month's last day
  timezone: string;
  currency: string; // ISO 4217
}

export interface EngineTransaction {
  id: string;
  kind: 'expense' | 'income'; // income = extra income on top of profile.income
  amount: Money; // > 0
  categoryId: string;
  occurredAt: Instant;
  oneTime?: boolean; // excluded from the burn rate, still subtracted from the balance
  source: 'manual' | 'recurring';
  recurringId?: string;
}

export type RecurringRule =
  | { freq: 'monthly'; day: number } // 1–31, clamped like payDay
  | { freq: 'weekly'; weekday: number } // 0 = Sunday
  | { freq: 'yearly'; month: number; day: number }; // month 1–12

export interface EngineRecurring {
  id: string;
  amount: Money;
  categoryId: string;
  rule: RecurringRule;
  nextDueAt: Instant;
  active: boolean;
}

export interface EngineBudget {
  categoryId: string;
  amount: Money; // per cycle
}

export interface EngineGoal {
  id: string;
  target: Money;
  saved: Money; // includes startingAmount
  deadline?: Instant;
  priority: number; // 1 = highest
  auto?: { amount: Money }; // planned contribution per cycle, booked on pay day
  createdAt: Instant;
  milestonesHit: number[]; // subset of [25, 50, 75, 100]
  completedAt?: Instant;
}

export interface EngineGoalContribution {
  goalId: string;
  amount: Money;
  at: Instant;
}

export interface EngineInput {
  profile: EngineProfile;
  transactions: EngineTransaction[]; // current cycle + at least the previous 60 days (rate, σ, p95)
  recurring: EngineRecurring[];
  budgets: EngineBudget[];
  goals: EngineGoal[];
  contributions: EngineGoalContribution[];
  sentAlertKeys?: string[]; // dedupe keys already created this cycle
}

export interface Cycle {
  id: string; // local start date YYYY-MM-DD
  start: Instant; // local midnight of the pay day that opened the cycle
  end: Instant; // local midnight of the next pay day
  elapsedDays: number; // fractional
  remainingDays: number; // D_rem, fractional, > 0
}

export type RunOut =
  | { status: 'insufficient-data'; daysOfData: number }
  | { status: 'lasts' } // balance survives past the next pay day
  | { status: 'runs-out'; date: Instant; earliest: Instant; latest: Instant; daysLeft: number }; // dates = local day starts

export interface Rate {
  recent: number; // EWMA, minor units/day (fractional allowed internally)
  cycle: number;
  blended: number;
  sigma: number;
  daysOfData: number;
}

export interface CategoryStatus {
  categoryId: string;
  spent: Money;
  budget?: Money;
  ratio?: number; // spent / budget
  level?: Level; // info ≥ 50 %, caution ≥ 80 %, alert ≥ 100 %
}

export type Feasibility = 'on-track' | 'tight' | 'not-realistic' | 'done' | 'no-deadline';

export interface GoalPlan {
  goalId: string;
  progress: number; // 0..1
  remaining: Money;
  perDay: Money; // ceil
  perWeek: Money;
  perMonth: Money;
  projectedDate?: Instant; // at the current contribution pace
  feasibility: Feasibility;
  suggestion?: { deadline?: Instant; perDay?: Money };
  nextMilestone?: 25 | 50 | 75 | 100;
}

export type TriggerKind =
  | 'category'
  | 'income-80'
  | 'over-income'
  | 'pace'
  | 'goal-at-risk'
  | 'recurring-due'
  | 'milestone'
  | 'daily-reminder'; // emitted by Functions (not computeSnapshot): key `daily:{YYYY-MM-DD}`, level 'reminder', vars {}

export interface Trigger {
  key: string; // `${cycle.id}:${kind}:${level}[:${subjectId}][:${suffix}]` — Firestore doc id in users/{uid}/alerts; suffix = milestone (25…100) or recurring due day YYYY-MM-DD
  kind: TriggerKind;
  level: Level;
  subjectId?: string; // categoryId / goalId / recurringId
  vars: Record<string, number | string>; // numbers only (minor units, days, %), never user text
}

export interface Snapshot {
  now: Instant;
  currency: string;
  cycle: Cycle;
  income: Money; // I (profile income + extra income this cycle)
  spent: Money; // S
  saved: Money; // C: goal contributions made this cycle (money moved out of the spendable balance)
  balance: Money; // B = I − S − C (may be negative)
  recurringFuture: Money; // R_future
  goalsFuture: Money; // G_future
  rate: Rate;
  runOut: RunOut;
  spentToday: Money;
  safeToday: Money; // floor(max(0, B + spentToday − R_future − G_future) / whole days left incl. today): stable within the day
  safeRemainingToday: Money; // max(0, safeToday − spentToday)
  categories: CategoryStatus[];
  goals: GoalPlan[];
  triggers: Trigger[]; // all currently true; consumers filter by sentAlertKeys
  mood: Mood;
}

export interface AffordResult {
  ok: boolean; // amount ≤ safeRemainingToday
  amount: Money;
  safeRemainingAfter: Money;
  shortfall: Money; // 0 when ok
  runOutAfter: RunOut; // projection if the purchase happens now
}
