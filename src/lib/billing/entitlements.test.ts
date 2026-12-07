import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GRACE_DAYS, PLAN_IDS, planById, type Feature, type PlanId } from '@/config/plans';
import { aiPerDay, allows, can, effectivePlan, historyStart, limit, LIMITED, warningAllowed, type LimitKey, type Subscription } from './entitlements';
import { applyEvent, extendTrial, grantPlan, reconcileItems, rulesView, startTrial, type BillingEvent } from './lifecycle';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 7, 12);

// §16.2 matrix, written out independently of plans.ts so a config edit that breaks the spec fails here.
const SPEC_LIMITS: Record<PlanId, Partial<Record<LimitKey, number | null>>> = {
  free: { budgetCategories: 5, savingsGoals: 1, recurring: 3, aiPerDay: 10, wallets: 1, historyMonths: 3 },
  plus: { budgetCategories: null, savingsGoals: 5, recurring: null, aiPerDay: 50, wallets: 2, historyMonths: null },
  premium: { budgetCategories: null, savingsGoals: null, recurring: null, aiPerDay: 200, wallets: null, historyMonths: null },
  vip: { budgetCategories: null, savingsGoals: null, recurring: null, aiPerDay: null, wallets: null, historyMonths: null },
};
const SPEC_FEATURES: Record<Feature, PlanId[]> = {
  'warnings.all': ['plus', 'premium', 'vip'],
  'runOut.range': ['plus', 'premium', 'vip'],
  'history.full': ['plus', 'premium', 'vip'],
};

describe('can / limit — every feature × every plan', () => {
  for (const plan of PLAN_IDS) {
    for (const [feature, plans] of Object.entries(SPEC_FEATURES) as [Feature, PlanId[]][]) {
      it(`${plan} ${plans.includes(plan) ? 'has' : 'lacks'} ${feature}`, () => expect(can(plan, feature)).toBe(plans.includes(plan)));
    }
    for (const [key, value] of Object.entries(SPEC_LIMITS[plan]) as [LimitKey, number | null][]) {
      it(`${plan} ${key} = ${value ?? 'unlimited'}`, () => expect(limit(plan, key)).toBe(value));
    }
  }

  it('allows one more only below the limit', () => {
    expect(allows('free', 'savingsGoals', 0)).toBe(true);
    expect(allows('free', 'savingsGoals', 1)).toBe(false);
    expect(allows('plus', 'savingsGoals', 4)).toBe(true);
    expect(allows('plus', 'savingsGoals', 5)).toBe(false);
    expect(allows('premium', 'savingsGoals', 10_000)).toBe(true);
  });

  it('VIP fair-use AI cap is finite and above Premium', () => {
    expect(aiPerDay('vip')).toBeGreaterThan(aiPerDay('premium'));
    expect(aiPerDay('free')).toBe(10);
  });

  it('Free keeps core money-safety warnings only', () => {
    expect(warningAllowed('free', { kind: 'category', level: 'alert' })).toBe(true);
    expect(warningAllowed('free', { kind: 'category', level: 'caution' })).toBe(false);
    expect(warningAllowed('free', { kind: 'category', level: 'info' })).toBe(false);
    expect(warningAllowed('free', { kind: 'over-income', level: 'urgent' })).toBe(true);
    expect(warningAllowed('free', { kind: 'pace', level: 'caution' })).toBe(true);
    expect(warningAllowed('free', { kind: 'income-80', level: 'caution' })).toBe(false);
    expect(warningAllowed('free', { kind: 'goal-at-risk', level: 'caution' })).toBe(false);
    expect(warningAllowed('free', { kind: 'milestone', level: 'info' })).toBe(true);
    expect(warningAllowed('plus', { kind: 'income-80', level: 'caution' })).toBe(true);
  });

  it('history window: Free 3 months, paid full', () => {
    expect(historyStart('free', NOW)).toBe(Date.UTC(2026, 8, 7, 12));
    expect(historyStart('plus', NOW)).toBeNull();
  });
});

describe('firestore.rules Free fallback matches plans.ts', () => {
  it('freeLimit() map equals the Free plan limits', () => {
    const rules = readFileSync('firestore.rules', 'utf8');
    const m = rules.match(/function freeLimit\(key\) \{\s*return (\{[^}]*\})\[key\];/);
    expect(m, 'freeLimit() block not found in firestore.rules').toBeTruthy();
    const fromRules = JSON.parse(m![1].replace(/'/g, '"'));
    const free = planById('free').limits;
    expect(fromRules).toEqual(Object.fromEntries(LIMITED.map(({ key }) => [key, free[key]])));
  });
});

describe('effectivePlan', () => {
  const base: Subscription = { plan: 'plus', status: 'active', provider: 'paddle' };
  it('no doc = Free', () => expect(effectivePlan(null, NOW)).toBe('free'));
  it('active within period', () => expect(effectivePlan({ ...base, currentPeriodEnd: NOW + DAY }, NOW)).toBe('plus'));
  it('active long past the period without renewal = Free', () => expect(effectivePlan({ ...base, currentPeriodEnd: NOW - 3 * DAY }, NOW)).toBe('free'));
  it('trial until trialEndsAt', () => {
    const t: Subscription = { plan: 'premium', status: 'trialing', provider: 'trial', trialEndsAt: NOW + DAY };
    expect(effectivePlan(t, NOW)).toBe('premium');
    expect(effectivePlan(t, NOW + 2 * DAY)).toBe('free');
  });
  it('past_due keeps the plan during grace only', () => {
    const p: Subscription = { ...base, status: 'past_due', graceEndsAt: NOW + DAY };
    expect(effectivePlan(p, NOW)).toBe('plus');
    expect(effectivePlan(p, NOW + 2 * DAY)).toBe('free');
  });
  it('canceled / refunded / paused = Free', () => {
    for (const status of ['canceled', 'refunded', 'paused'] as const) expect(effectivePlan({ ...base, status }, NOW)).toBe('free');
  });
  it('paidThrough keeps the higher plan until it ends', () => {
    const d: Subscription = { ...base, currentPeriodEnd: NOW + 30 * DAY, paidThrough: { plan: 'vip', until: NOW + DAY } };
    expect(effectivePlan(d, NOW)).toBe('vip');
    expect(effectivePlan(d, NOW + 2 * DAY)).toBe('plus');
  });
});

describe('applyEvent — lifecycle', () => {
  const ev = (over: Partial<Extract<BillingEvent, { type: 'subscription' }>> = {}): BillingEvent => ({
    type: 'subscription',
    id: 'evt_1',
    occurredAt: NOW,
    customerId: 'ctm_1',
    subscriptionId: 'sub_1',
    plan: 'plus',
    interval: 'monthly',
    status: 'active',
    currentPeriodEnd: NOW + 30 * DAY,
    cancelAtPeriodEnd: false,
    ...over,
  });

  it('upgrade from Free takes effect immediately', () => {
    const s = applyEvent(null, ev(), NOW)!;
    expect(effectivePlan(s, NOW)).toBe('plus');
  });

  it('upgrade Plus → Premium is immediate', () => {
    const s1 = applyEvent(null, ev(), NOW)!;
    const s2 = applyEvent(s1, ev({ plan: 'premium', occurredAt: NOW + 1 }), NOW + 1)!;
    expect(effectivePlan(s2, NOW + 1)).toBe('premium');
    expect(s2.paidThrough).toBeUndefined();
  });

  it('downgrade keeps the paid plan until the period ends', () => {
    const s1 = applyEvent(null, ev({ plan: 'premium' }), NOW)!;
    const s2 = applyEvent(s1, ev({ plan: 'plus', occurredAt: NOW + DAY }), NOW + DAY)!;
    expect(effectivePlan(s2, NOW + DAY)).toBe('premium');
    expect(effectivePlan(s2, NOW + 31 * DAY)).toBe('plus');
  });

  it('cancel: access continues until period end, then Free on the canceled event', () => {
    const s1 = applyEvent(null, ev(), NOW)!;
    const s2 = applyEvent(s1, ev({ cancelAtPeriodEnd: true, occurredAt: NOW + DAY }), NOW + DAY)!;
    expect(s2.cancelAtPeriodEnd).toBe(true);
    expect(effectivePlan(s2, NOW + DAY)).toBe('plus');
    const s3 = applyEvent(s2, ev({ status: 'canceled', occurredAt: NOW + 30 * DAY }), NOW + 30 * DAY)!;
    expect(effectivePlan(s3, NOW + 30 * DAY)).toBe('free');
  });

  it(`payment failed: ${GRACE_DAYS}-day grace, kept across repeated past_due events, then Free`, () => {
    const s1 = applyEvent(null, ev(), NOW)!;
    const s2 = applyEvent(s1, ev({ status: 'past_due', occurredAt: NOW + DAY }), NOW + DAY)!;
    expect(s2.graceEndsAt).toBe(NOW + DAY + GRACE_DAYS * DAY);
    const s3 = applyEvent(s2, ev({ status: 'past_due', occurredAt: NOW + 2 * DAY }), NOW + 2 * DAY)!;
    expect(s3.graceEndsAt).toBe(s2.graceEndsAt);
    expect(effectivePlan(s3, NOW + 3 * DAY)).toBe('plus');
    expect(effectivePlan(s3, NOW + (GRACE_DAYS + 2) * DAY)).toBe('free');
    const s4 = applyEvent(s3, ev({ status: 'active', occurredAt: NOW + 3 * DAY }), NOW + 3 * DAY)!;
    expect(s4.graceEndsAt).toBeUndefined();
  });

  it('refund reverts to Free', () => {
    const s1 = applyEvent(null, ev(), NOW)!;
    const s2 = applyEvent(s1, { type: 'refund', id: 'evt_r', occurredAt: NOW + DAY, subscriptionId: 'sub_1' }, NOW + DAY)!;
    expect(s2.status).toBe('refunded');
    expect(effectivePlan(s2, NOW + DAY)).toBe('free');
  });

  it('refund for another subscription is ignored', () => {
    const s1 = applyEvent(null, ev(), NOW)!;
    expect(applyEvent(s1, { type: 'refund', id: 'evt_r', occurredAt: NOW + DAY, subscriptionId: 'sub_other' }, NOW + DAY)).toBeNull();
  });

  it('out-of-order (older) events are ignored', () => {
    const s1 = applyEvent(null, ev({ occurredAt: NOW + DAY }), NOW + DAY)!;
    expect(applyEvent(s1, ev({ status: 'canceled', occurredAt: NOW }), NOW + DAY)).toBeNull();
  });

  it('trialUsed survives a paid subscription', () => {
    const t = startTrial(null, NOW);
    expect(t.ok).toBe(true);
    const s = applyEvent(t.ok ? t.sub : null, ev(), NOW)!;
    expect(s.trialUsed).toBe(true);
  });
});

describe('trial, grants, rules view, reconcile', () => {
  it('trial: 7-day Premium once per account', () => {
    const t = startTrial(null, NOW);
    expect(t.ok && effectivePlan(t.sub, NOW)).toBe('premium');
    expect(t.ok && effectivePlan(t.sub, NOW + 8 * DAY)).toBe('free');
    expect(startTrial(t.ok ? t.sub : null, NOW + 9 * DAY)).toEqual({ ok: false, reason: 'trial-used' });
  });

  it('no trial while a paid plan is active', () => {
    expect(startTrial({ plan: 'plus', status: 'active', provider: 'paddle' }, NOW)).toEqual({ ok: false, reason: 'already-paid' });
  });

  it('admin grant / revoke / extend trial', () => {
    expect(effectivePlan(grantPlan(null, 'vip', 30, NOW), NOW + 29 * DAY)).toBe('vip');
    expect(effectivePlan(grantPlan(null, 'vip', null, NOW), NOW + 999 * DAY)).toBe('vip');
    expect(effectivePlan(grantPlan({ plan: 'vip', status: 'active', provider: 'manual' }, 'free', null, NOW), NOW)).toBe('free');
    const t = extendTrial({ plan: 'premium', status: 'trialing', provider: 'trial', trialEndsAt: NOW + DAY, trialUsed: true }, 7, NOW);
    expect(t.trialEndsAt).toBe(NOW + 8 * DAY);
  });

  it('rules view: limits of the plan in force and when they lapse', () => {
    expect(rulesView(null, NOW)).toEqual({ limits: { savingsGoals: 1, recurring: 3, budgetCategories: 5 }, limitsUntil: null });
    const trial = startTrial(null, NOW);
    const v = rulesView(trial.ok ? trial.sub : null, NOW);
    expect(v.limits.savingsGoals).toBeNull();
    expect(v.limitsUntil).toBe(NOW + 7 * DAY);
  });

  it('reconcile keeps the oldest, archives newer, restores on upgrade, is idempotent', () => {
    const items = [
      { id: 'c', createdAt: 3, archived: false },
      { id: 'a', createdAt: 1, archived: false },
      { id: 'b', createdAt: 2, archived: false },
    ];
    expect(reconcileItems(items, 1)).toEqual({ archive: ['b', 'c'], restore: [], active: 1 });
    const archived = items.map((i) => ({ ...i, archived: i.id !== 'a' }));
    expect(reconcileItems(archived, 1)).toEqual({ archive: [], restore: [], active: 1 });
    expect(reconcileItems(archived, 2)).toEqual({ archive: [], restore: ['b'], active: 2 });
    expect(reconcileItems(archived, null)).toEqual({ archive: [], restore: ['b', 'c'], active: 3 });
  });
});
