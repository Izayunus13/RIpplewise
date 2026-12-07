// Subscription lifecycle (PROMPT §16.5) as pure functions: the webhook route, the admin route and Cloud Functions
// call these, so every transition is unit-tested without Firestore or a provider.
import { GRACE_DAYS, planById, planRank, TRIAL, type Interval, type PlanId } from '@/config/plans';
import { effectivePlan, LIMITED, planChangesAt, type LimitKey, type Subscription } from './entitlements';

const DAY = 86_400_000;

/** A verified provider event, already mapped to our plans (see provider.ts). */
export type BillingEvent =
  | {
      type: 'subscription';
      id: string;
      occurredAt: number;
      uid?: string;
      customerId: string;
      subscriptionId: string;
      plan: PlanId;
      interval: Interval;
      status: 'active' | 'trialing' | 'past_due' | 'paused' | 'canceled';
      currentPeriodEnd?: number;
      cancelAtPeriodEnd: boolean;
    }
  | { type: 'refund'; id: string; occurredAt: number; subscriptionId: string; uid?: string }
  | { type: 'ignored'; id: string };

/** New subscription state after a provider event, or null when the event changes nothing (stale or foreign). */
export function applyEvent(sub: Subscription | null, ev: BillingEvent, now: number): Subscription | null {
  if (ev.type === 'ignored') return null;
  if (sub?.lastEventAt !== undefined && ev.occurredAt < sub.lastEventAt) return null;

  if (ev.type === 'refund') {
    if (!sub || sub.subscriptionId !== ev.subscriptionId) return null;
    const rest: Subscription = { ...sub };
    delete rest.paidThrough;
    delete rest.graceEndsAt;
    return { ...rest, plan: 'free', status: 'refunded', cancelAtPeriodEnd: false, lastEventAt: ev.occurredAt, updatedAt: now };
  }

  // Downgrade (§16.5): the plan that was paid for stays until the end of the period it covers.
  let paidThrough = sub?.paidThrough && sub.paidThrough.until > now ? sub.paidThrough : undefined;
  if (
    sub?.provider === 'paddle' &&
    sub.status === 'active' &&
    sub.currentPeriodEnd !== undefined &&
    sub.currentPeriodEnd > now &&
    planRank(ev.plan) < planRank(sub.plan)
  ) {
    paidThrough = { plan: sub.plan, until: sub.currentPeriodEnd };
  }
  if (paidThrough && planRank(paidThrough.plan) <= planRank(ev.plan)) paidThrough = undefined;

  const graceEndsAt =
    ev.status === 'past_due' ? (sub?.status === 'past_due' && sub.graceEndsAt !== undefined ? sub.graceEndsAt : now + GRACE_DAYS * DAY) : undefined;

  const next: Subscription = {
    plan: ev.plan,
    // Paddle trials would need a card at checkout; our trial is the card-free one (startTrial), so treat "trialing" as paid.
    status: ev.status === 'trialing' ? 'active' : ev.status,
    provider: 'paddle',
    interval: ev.interval,
    cancelAtPeriodEnd: ev.cancelAtPeriodEnd,
    customerId: ev.customerId,
    subscriptionId: ev.subscriptionId,
    lastEventAt: ev.occurredAt,
    updatedAt: now,
    ...(ev.currentPeriodEnd !== undefined && { currentPeriodEnd: ev.currentPeriodEnd }),
    ...(graceEndsAt !== undefined && { graceEndsAt }),
    ...(paidThrough && { paidThrough }),
    ...(sub?.trialUsed && { trialUsed: true }),
  };
  return next;
}

export type TrialResult = { ok: true; sub: Subscription } | { ok: false; reason: 'trial-used' | 'already-paid' };

/** §16.5: one card-free Premium trial per account. */
export function startTrial(sub: Subscription | null, now: number): TrialResult {
  if (sub?.trialUsed) return { ok: false, reason: 'trial-used' };
  if (effectivePlan(sub, now) !== 'free') return { ok: false, reason: 'already-paid' };
  return {
    ok: true,
    sub: { plan: TRIAL.plan, status: 'trialing', provider: 'trial', trialEndsAt: now + TRIAL.days * DAY, trialUsed: true, updatedAt: now },
  };
}

/** Admin grant (§16.7): a manual plan, optionally for a number of days. */
export function grantPlan(sub: Subscription | null, plan: PlanId, days: number | null, now: number): Subscription {
  if (plan === 'free') return { ...(sub?.trialUsed && { trialUsed: true }), plan: 'free', status: 'canceled', provider: 'manual', updatedAt: now };
  return {
    plan,
    status: 'active',
    provider: 'manual',
    updatedAt: now,
    ...(days !== null && { currentPeriodEnd: now + days * DAY }),
    ...(sub?.trialUsed && { trialUsed: true }),
  };
}

/** Admin "extend trial" (§16.7): pushes the end of the current (or a new) trial. */
export function extendTrial(sub: Subscription | null, days: number, now: number): Subscription {
  const from = sub?.status === 'trialing' && sub.trialEndsAt !== undefined && sub.trialEndsAt > now ? sub.trialEndsAt : now;
  return { plan: sub?.status === 'trialing' ? sub.plan : TRIAL.plan, status: 'trialing', provider: 'trial', trialEndsAt: from + days * DAY, trialUsed: true, updatedAt: now };
}

/**
 * What firestore.rules reads (it cannot run effectivePlan): the limits of the plan in force and the instant they
 * stop being valid. After `limitsUntil` the rules fall back to Free limits until the server reconciles.
 */
export function rulesView(sub: Subscription | null, now: number): { limits: Record<LimitKey, number | null>; limitsUntil: number | null } {
  const plan = planById(effectivePlan(sub, now));
  const limits = Object.fromEntries(LIMITED.map(({ key }) => [key, plan.limits[key]])) as Record<LimitKey, number | null>;
  return { limits, limitsUntil: planChangesAt(sub, now) };
}

export type LimitedItem = { id: string; createdAt: number; archived: boolean };

/**
 * §16.5 "never delete data": the oldest `max` items stay usable, newer ones are archived (read-only) and come back
 * in creation order when the plan allows more. Deterministic, so running it twice changes nothing.
 */
export function reconcileItems(items: LimitedItem[], max: number | null): { archive: string[]; restore: string[]; active: number } {
  const sorted = [...items].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const keep = max === null ? sorted.length : Math.min(max, sorted.length);
  const archive = sorted.slice(keep).filter((i) => !i.archived).map((i) => i.id);
  const restore = sorted.slice(0, keep).filter((i) => i.archived).map((i) => i.id);
  return { archive, restore, active: keep };
}
