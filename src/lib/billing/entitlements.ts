// Entitlements (PROMPT §16.3). Pure: shared by the client (locks UI), the Next server and Cloud Functions (enforce).
// The subscription doc users/{uid}/subscription/current is written only by the server (webhooks, admin, trial).
import { z } from 'zod';
import { AI_FAIR_USE_PER_DAY, planById, planRank, type Feature, type Plan, type PlanId } from '@/config/plans';

const instant = z.number().int().nonnegative();
const planId = z.enum(['free', 'plus', 'premium', 'vip']);

export const SubscriptionSchema = z.object({
  plan: planId,
  status: z.enum(['active', 'trialing', 'past_due', 'paused', 'canceled', 'refunded']),
  provider: z.enum(['paddle', 'manual', 'trial']),
  interval: z.enum(['monthly', 'yearly']).optional(),
  currentPeriodEnd: instant.optional(),
  cancelAtPeriodEnd: z.boolean().optional(),
  trialEndsAt: instant.optional(),
  trialUsed: z.boolean().optional(),
  graceEndsAt: instant.optional(),
  /** After a downgrade the paid-for plan stays until the period it was paid for ends (§16.5). */
  paidThrough: z.object({ plan: planId, until: instant }).optional(),
  customerId: z.string().max(128).optional(),
  subscriptionId: z.string().max(128).optional(),
  /** occurred_at of the last applied provider event; older events are ignored (webhooks may arrive out of order). */
  lastEventAt: instant.optional(),
  updatedAt: instant.optional(),
});
export type Subscription = z.infer<typeof SubscriptionSchema>;

export type LimitKey = keyof Plan['limits'];
/** Collections whose size a plan limits, and the limit that applies to each. */
export const LIMITED: ReadonlyArray<{ collection: 'goals' | 'recurring' | 'budgets'; key: LimitKey }> = [
  { collection: 'goals', key: 'savingsGoals' },
  { collection: 'recurring', key: 'recurring' },
  { collection: 'budgets', key: 'budgetCategories' },
];

const DAY = 86_400_000;
/** How long an active subscription stays paid after currentPeriodEnd without a renewal event (late webhooks). */
export const RENEWAL_SLACK = 2 * DAY;

/** The plan in force at `now` (§16.5 lifecycle). No subscription doc = Free. */
export function effectivePlan(sub: Subscription | null | undefined, now: number): PlanId {
  if (!sub) return 'free';
  let plan: PlanId = 'free';
  switch (sub.status) {
    case 'active':
      plan = sub.currentPeriodEnd === undefined || now < sub.currentPeriodEnd + RENEWAL_SLACK ? sub.plan : 'free';
      break;
    case 'trialing':
      plan = sub.trialEndsAt !== undefined && now < sub.trialEndsAt ? sub.plan : 'free';
      break;
    case 'past_due':
      plan = sub.graceEndsAt !== undefined && now < sub.graceEndsAt ? sub.plan : 'free';
      break;
  }
  const pt = sub.paidThrough;
  if (pt && now < pt.until && planRank(pt.plan) > planRank(plan) && sub.status !== 'refunded') plan = pt.plan;
  return plan;
}

/** When the effective plan can next change without a new event (trial end, grace end, paid-through end). */
export function planChangesAt(sub: Subscription | null | undefined, now: number): number | null {
  if (!sub) return null;
  const at = [
    sub.status === 'trialing' ? sub.trialEndsAt : undefined,
    sub.status === 'past_due' ? sub.graceEndsAt : undefined,
    sub.status === 'active' && sub.currentPeriodEnd !== undefined ? sub.currentPeriodEnd + RENEWAL_SLACK : undefined,
    sub.paidThrough?.until,
  ].filter((t): t is number => t !== undefined && t > now);
  return at.length ? Math.min(...at) : null;
}

export const can = (plan: PlanId, feature: Feature): boolean => planById(plan).features.includes(feature);

/** The limit for a plan; null = unlimited. */
export const limit = (plan: PlanId, key: LimitKey): number | null => planById(plan).limits[key];

/** True when one more item fits (count = items the user has now). */
export const allows = (plan: PlanId, key: LimitKey, count: number): boolean => {
  const l = limit(plan, key);
  return l === null || count < l;
};

/** Ripplewise AI messages per day; VIP's "fair-use unlimited" is a high fixed cap. */
export const aiPerDay = (plan: PlanId): number => limit(plan, 'aiPerDay') ?? AI_FAIR_USE_PER_DAY;

/** Free keeps the core money-safety warnings (§16.1): 100% budget, over income, run-out. */
export function warningAllowed(plan: PlanId, t: { kind: string; level: string }): boolean {
  if (can(plan, 'warnings.all')) return true;
  if (t.kind === 'category') return t.level === 'alert';
  return t.kind !== 'income-80' && t.kind !== 'goal-at-risk';
}

/** Oldest instant a Free user can see in history lists (data itself is kept). */
export function historyStart(plan: PlanId, now: number): number | null {
  const months = limit(plan, 'historyMonths');
  if (months === null || can(plan, 'history.full')) return null;
  const d = new Date(now);
  d.setMonth(d.getMonth() - months);
  return d.getTime();
}
