/**
 * Subscription plans — the single source of truth for plan limits and prices (PROMPT §16.2).
 * No other file may hard-code a plan limit; UI copy reads these numbers as ICU arguments.
 *
 * PRICES ARE PLACEHOLDERS: configurable per currency, awaiting the owner's confirmation (DECISIONS.md X9 / §18 L-log).
 * Amounts are whole currency units per billing period; yearly = 10 × monthly ("2 months free").
 * Billing (§16.3–16.5) is not built yet: nothing here is enforced on the server.
 */

export type PlanId = 'free' | 'plus' | 'premium' | 'vip';
export type Interval = 'monthly' | 'yearly';
/** null = unlimited. */
type Limit = number | null;

export type Plan = {
  id: PlanId;
  /** Price per period, per currency. Change these once the owner confirms (§16.2 placeholders). */
  prices: Record<string, Record<Interval, number>>;
  badge?: 'popular' | 'vip';
  limits: {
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

export const DEFAULT_PLAN_CURRENCY = 'IDR';

export const PLANS: readonly Plan[] = [
  {
    id: 'free',
    prices: { IDR: { monthly: 0, yearly: 0 } },
    limits: { budgetCategories: 5, savingsGoals: 1, recurring: 3, aiPerDay: 10, wallets: 1, historyMonths: 3, familyMembers: 0 },
  },
  {
    id: 'plus',
    prices: { IDR: { monthly: 19_000, yearly: 190_000 } },
    limits: { budgetCategories: null, savingsGoals: 5, recurring: null, aiPerDay: 50, wallets: 2, historyMonths: null, familyMembers: 0 },
  },
  {
    id: 'premium',
    prices: { IDR: { monthly: 49_000, yearly: 490_000 } },
    badge: 'popular',
    limits: { budgetCategories: null, savingsGoals: null, recurring: null, aiPerDay: 200, wallets: null, historyMonths: null, familyMembers: 0 },
  },
  {
    id: 'vip',
    prices: { IDR: { monthly: 99_000, yearly: 990_000 } },
    badge: 'vip',
    limits: { budgetCategories: null, savingsGoals: null, recurring: null, aiPerDay: null, wallets: null, historyMonths: null, familyMembers: 5 },
  },
];

/** Months a yearly plan gives for free, from the config (12 − yearly / monthly). */
export function freeMonths(plan: Plan, currency = DEFAULT_PLAN_CURRENCY): number {
  const p = plan.prices[currency];
  return p && p.monthly > 0 ? Math.round(12 - p.yearly / p.monthly) : 0;
}
