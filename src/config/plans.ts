/**
 * Subscription plans — the single source of truth for plan limits and prices (PROMPT §16.2).
 * No other file may hard-code a plan limit; UI copy reads these numbers as ICU arguments.
 *
 * Prices: USD 19 / 49 / 99 a month, confirmed by the owner on 2026-12-07 (§17 USD over the §16 IDR placeholders).
 * Amounts are whole currency units per billing period; yearly = 10 × monthly ("2 months free").
 * Enforcement: src/lib/billing/entitlements.ts (shared), firestore.rules (FREE_LIMITS block, kept equal by a test)
 * and the reconcile Cloud Function. Provider price ids live in env (PADDLE_PRICE_<PLAN>_<INTERVAL>), not here.
 */

export type PlanId = 'free' | 'plus' | 'premium' | 'vip';
export type Interval = 'monthly' | 'yearly';
/** null = unlimited. */
type Limit = number | null;

/** Feature flags from the §16.2 matrix that exist in the app. Unbuilt rows are not listed (DECISIONS X5). */
export type Feature =
  | 'warnings.all' // 50/80% category, 80% income, goal at risk (Free keeps 100% budget, over income, run-out)
  | 'runOut.range' // likely range next to the run-out date
  | 'history.full'; // Free sees the last historyMonths months; data is never deleted

export type Plan = {
  id: PlanId;
  features: readonly Feature[];
  /** Price per period, per currency. Change these once the owner confirms (§16.2 placeholders). */
  prices: Record<string, Record<Interval, number>>;
  badge?: 'popular' | 'vip';
  limits: {
    /** Budgets set (one per category). */
    budgetCategories: Limit;
    savingsGoals: Limit;
    recurring: Limit;
    /** Ripplewise AI messages per day; null on VIP = fair-use unlimited. */
    aiPerDay: Limit;
    wallets: Limit;
    /** Visible history in months (data is never deleted); null = full. */
    historyMonths: Limit;
    familyMembers: number;
  };
};

/** §16.5: one 7-day Premium trial per account, no card. */
export const TRIAL = { plan: 'premium' as PlanId, days: 7 };
/** §16.5: days a failed payment keeps the paid plan before falling back to Free. */
export const GRACE_DAYS = 5;
/** VIP "fair-use unlimited" AI: the daily cap that applies when aiPerDay is null. */
export const AI_FAIR_USE_PER_DAY = 1000;

export const DEFAULT_PLAN_CURRENCY = 'USD'; // owner's call 2026-12-07: prices in US dollars

export const PLANS: readonly Plan[] = [
  {
    id: 'free',
    features: [],
    prices: { USD: { monthly: 0, yearly: 0 } },
    limits: { budgetCategories: 5, savingsGoals: 1, recurring: 3, aiPerDay: 10, wallets: 1, historyMonths: 3, familyMembers: 0 },
  },
  {
    id: 'plus',
    features: ['warnings.all', 'runOut.range', 'history.full'],
    prices: { USD: { monthly: 19, yearly: 190 } },
    limits: { budgetCategories: null, savingsGoals: 5, recurring: null, aiPerDay: 50, wallets: 2, historyMonths: null, familyMembers: 0 },
  },
  {
    id: 'premium',
    features: ['warnings.all', 'runOut.range', 'history.full'],
    prices: { USD: { monthly: 49, yearly: 490 } },
    badge: 'popular',
    limits: { budgetCategories: null, savingsGoals: null, recurring: null, aiPerDay: 200, wallets: null, historyMonths: null, familyMembers: 0 },
  },
  {
    id: 'vip',
    features: ['warnings.all', 'runOut.range', 'history.full'],
    prices: { USD: { monthly: 99, yearly: 990 } },
    badge: 'vip',
    limits: { budgetCategories: null, savingsGoals: null, recurring: null, aiPerDay: null, wallets: null, historyMonths: null, familyMembers: 5 },
  },
];

/** Months a yearly plan gives for free, from the config (12 − yearly / monthly). */
export function freeMonths(plan: Plan, currency = DEFAULT_PLAN_CURRENCY): number {
  const p = plan.prices[currency];
  return p && p.monthly > 0 ? Math.round(12 - p.yearly / p.monthly) : 0;
}

export const PLAN_IDS: readonly PlanId[] = PLANS.map((p) => p.id);
export const planById = (id: PlanId): Plan => PLANS.find((p) => p.id === id) ?? PLANS[0];
/** Order Free < Plus < Premium < VIP, for upgrade / downgrade decisions. */
export const planRank = (id: PlanId) => PLAN_IDS.indexOf(id);
