import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';

const { serverTimestamp, increment } = firebase.firestore.FieldValue;
const ts = (iso: string) => firebase.firestore.Timestamp.fromDate(new Date(iso));

// Skipped in plain `vitest run`; `npm run test:rules` starts the emulator and sets FIRESTORE_EMULATOR_HOST.
describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)('firestore.rules', () => {
  let env: RulesTestEnvironment;
  const alice = () => env.authenticatedContext('alice').firestore();
  const bob = () => env.authenticatedContext('bob').firestore();
  const anon = () => env.unauthenticatedContext().firestore();
  const seed = (path: string, data: object) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(path).set(data);
    });

  const tx = (over: object = {}) => ({
    kind: 'expense',
    amount: 25_000,
    categoryId: 'food',
    occurredAt: ts('2026-12-07T05:00:00Z'),
    oneTime: false,
    source: 'manual',
    createdAt: serverTimestamp(),
    ...over,
  });
  const goal = (over: object = {}) => ({
    name: 'Laptop',
    icon: 'laptop',
    target: 10_000_000,
    saved: 0,
    startingAmount: 0,
    priority: 1,
    milestonesHit: [],
    createdAt: serverTimestamp(),
    ...over,
  });
  const profile = {
    locale: 'id',
    currency: 'IDR',
    timezone: 'Asia/Jakarta',
    timezoneSource: 'auto',
    payDay: 25,
    income: 5_000_000,
    notify: { enabled: true, dailyTime: '20:00', quietStart: '22:00', quietEnd: '07:00' },
    onboarding: { step: 'done', done: true },
    updatedAt: serverTimestamp(),
  };

  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: 'demo-ripplewise',
      firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    });
  });
  beforeEach(() => env.clearFirestore());
  afterAll(() => env.cleanup());

  describe('tenant isolation', () => {
    it('owner reads and writes own profile; others and anonymous cannot', async () => {
      await assertSucceeds(alice().doc('users/alice').set(profile));
      await assertSucceeds(alice().doc('users/alice').get());
      await assertFails(bob().doc('users/alice').get());
      await assertFails(anon().doc('users/alice').get());
      await assertFails(bob().doc('users/alice').set(profile, { merge: true }));
      await assertFails(bob().collection('users/alice/transactions').get());
      await assertFails(bob().collection('users/alice/transactions').doc().set(tx()));
    });

    it('unknown subcollections and top-level collections are denied', async () => {
      await assertFails(alice().doc('users/alice/rateLimits/ai').get());
      await assertFails(alice().doc('users/alice/rateLimits/ai').set({ tokens: 99 }));
      await assertFails(alice().doc('users/alice/secrets/x').set({ a: 1 }));
      await assertFails(alice().doc('rateLimits/alice').set({ tokens: 99 }));
      await assertFails(alice().collection('users').get());
    });
  });

  describe('profile', () => {
    it('partial onboarding writes merge; schema is enforced', async () => {
      await assertSucceeds(alice().doc('users/alice').set({ locale: 'id', updatedAt: serverTimestamp() }));
      await assertSucceeds(alice().doc('users/alice').set({ currency: 'IDR', payDay: 31 }, { merge: true }));
      await assertFails(alice().doc('users/alice').set({ currency: 'idr' }, { merge: true }));
      await assertFails(alice().doc('users/alice').set({ payDay: 32 }, { merge: true }));
      await assertFails(alice().doc('users/alice').set({ income: 1.5 }, { merge: true }));
      await assertFails(alice().doc('users/alice').set({ isAdmin: true }, { merge: true }));
      await assertFails(alice().doc('users/alice').set({ notify: { enabled: true, dailyTime: '25:00', quietStart: '22:00', quietEnd: '07:00' } }, { merge: true }));
      await assertFails(alice().doc('users/alice').set({ onboarding: { step: 'hacked', done: true } }, { merge: true }));
      await assertSucceeds(alice().doc('users/alice').set({ theme: 'dark' }, { merge: true }));
      await assertFails(alice().doc('users/alice').set({ theme: 'blue' }, { merge: true }));
      await assertFails(alice().doc('users/alice').set({ theme: 1 }, { merge: true }));
      await assertSucceeds(alice().doc('users/alice').set({ backgroundMotion: false }, { merge: true }));
      await assertFails(alice().doc('users/alice').set({ backgroundMotion: 'off' }, { merge: true }));
      await assertFails(alice().doc('users/alice').set({ backgroundMotion: 1 }, { merge: true }));
    });

    it('nextTickAt is server-only and the profile cannot be deleted by the client', async () => {
      await assertFails(alice().doc('users/alice').set({ ...profile, nextTickAt: ts('2026-12-08T00:00:00Z') }));
      await seed('users/alice', { locale: 'id', nextTickAt: ts('2026-12-08T00:00:00Z') });
      await assertFails(alice().doc('users/alice').update({ nextTickAt: ts('2030-01-01T00:00:00Z') }));
      await assertSucceeds(alice().doc('users/alice').update({ locale: 'en' }));
      await assertFails(alice().doc('users/alice').delete());
    });
  });

  describe('transactions', () => {
    const col = () => alice().collection('users/alice/transactions');

    it('valid manual expense with server createdAt', async () => {
      await assertSucceeds(col().doc('t1').set(tx({ note: 'Nasi goreng' })));
    });

    it('amount must be an int in (0, 1e13)', async () => {
      for (const amount of [0, -1, 1.5, 1e13, '100']) await assertFails(col().doc().set(tx({ amount })));
      await assertSucceeds(col().doc().set(tx({ amount: 1e13 - 1 })));
    });

    it('rejects bad enums, long notes, extra fields, client-set createdAt and recurring source', async () => {
      await assertFails(col().doc().set(tx({ kind: 'transfer' })));
      await assertFails(col().doc().set(tx({ note: 'x'.repeat(281) })));
      await assertFails(col().doc().set(tx({ note: '' })));
      await assertFails(col().doc().set(tx({ uid: 'bob' })));
      await assertFails(col().doc().set(tx({ createdAt: ts('2020-01-01T00:00:00Z') })));
      await assertFails(col().doc().set(tx({ source: 'recurring', recurringId: 'r1' })));
      await assertFails(col().doc().set(tx({ occurredAt: '2026-12-07' })));
    });

    it('update keeps createdAt/source; delete allowed', async () => {
      await assertSucceeds(col().doc('t1').set(tx()));
      await assertSucceeds(col().doc('t1').update({ amount: 30_000, categoryId: 'transport' }));
      await assertFails(col().doc('t1').update({ createdAt: ts('2020-01-01T00:00:00Z') }));
      await assertFails(col().doc('t1').update({ source: 'recurring' }));
      await assertFails(col().doc('t1').update({ amount: 0 }));
      await assertSucceeds(col().doc('t1').delete());
    });

    it('owner may edit a server-logged recurring transaction without changing its origin', async () => {
      await seed('users/alice/transactions/rec1', { ...tx(), source: 'recurring', recurringId: 'r1', createdAt: ts('2026-12-01T00:00:00Z') });
      await assertSucceeds(col().doc('rec1').update({ note: 'Kos' }));
      await assertFails(col().doc('rec1').update({ recurringId: 'r2' }));
    });
  });

  describe('categories, budgets, recurring', () => {
    it('categories: built-in key or custom name; no delete', async () => {
      const c = alice().collection('users/alice/categories');
      await assertSucceeds(c.doc('food').set({ key: 'food', icon: 'utensils', color: '#5EEAD4', archived: false, order: 0 }));
      await assertSucceeds(c.doc('c2').set({ name: 'Kopi', icon: 'coffee', color: '#fff', archived: false, order: 10 }));
      await assertFails(c.doc('c3').set({ key: 'casino', icon: 'x', color: '#fff', archived: false, order: 1 }));
      await assertFails(c.doc('c4').set({ icon: 'x', color: '#fff', archived: false, order: 1 }));
      await assertSucceeds(c.doc('food').update({ archived: true }));
      await assertFails(c.doc('food').delete());
    });

    it('budgets: positive int only, deletable', async () => {
      const b = alice().doc('users/alice/budgets/food');
      await assertSucceeds(b.set({ amount: 1_500_000 }));
      await assertFails(b.set({ amount: 0 }));
      await assertFails(b.set({ amount: 100, note: 'x' }));
      await assertSucceeds(b.delete());
    });

    it('recurring: rule shape per frequency', async () => {
      const r = alice().collection('users/alice/recurring');
      const base = { name: 'Kos', amount: 1_200_000, categoryId: 'bills', nextDueAt: ts('2026-12-31T17:00:00Z'), active: true, createdAt: serverTimestamp() };
      await assertSucceeds(r.doc('r1').set({ ...base, rule: { freq: 'monthly', day: 1 } }));
      await assertSucceeds(r.doc('r2').set({ ...base, rule: { freq: 'weekly', weekday: 6 } }));
      await assertSucceeds(r.doc('r3').set({ ...base, rule: { freq: 'yearly', month: 2, day: 29 } }));
      await assertFails(r.doc('r4').set({ ...base, rule: { freq: 'weekly', weekday: 7 } }));
      await assertFails(r.doc('r5').set({ ...base, rule: { freq: 'monthly', day: 1, weekday: 1 } }));
      await assertFails(r.doc('r6').set({ ...base, rule: { freq: 'daily' } }));
      await assertSucceeds(r.doc('r1').update({ active: false }));
      await assertSucceeds(r.doc('r1').delete());
    });
  });

  describe('goals and contributions', () => {
    it('create requires saved == startingAmount and valid milestones', async () => {
      const g = alice().collection('users/alice/goals');
      await assertSucceeds(g.doc('g1').set(goal({ deadline: ts('2027-06-01T00:00:00Z'), auto: { amount: 500_000 } })));
      await assertSucceeds(g.doc('g2').set(goal({ saved: 3_000_000, startingAmount: 3_000_000, milestonesHit: [25] })));
      await assertFails(g.doc('g3').set(goal({ saved: 9_000_000 })));
      await assertFails(g.doc('g4').set(goal({ milestonesHit: [30] })));
      await assertFails(g.doc('g5').set(goal({ priority: 9 })));
      await assertFails(g.doc('g6').set(goal({ auto: { amount: 0 } })));
    });

    it('contribution batch with increment succeeds; milestonesHit and startingAmount are not client-editable', async () => {
      await assertSucceeds(alice().doc('users/alice/goals/g1').set(goal()));
      const db = alice();
      const batch = db.batch();
      batch.set(db.collection('users/alice/goalContributions').doc('c1'), { goalId: 'g1', amount: 2_500_000, at: serverTimestamp(), source: 'manual' });
      batch.update(db.doc('users/alice/goals/g1'), { saved: increment(2_500_000) });
      await assertSucceeds(batch.commit());
      await assertFails(db.doc('users/alice/goals/g1').update({ milestonesHit: [25] }));
      await assertFails(db.doc('users/alice/goals/g1').update({ startingAmount: 5 }));
      await assertSucceeds(db.doc('users/alice/goals/g1').update({ name: 'MacBook', priority: 2 }));
    });

    it('contributions are immutable, manual-only, server-timed; deletable', async () => {
      const c = alice().collection('users/alice/goalContributions');
      await assertSucceeds(c.doc('c1').set({ goalId: 'g1', amount: 10_000, at: serverTimestamp(), source: 'manual' }));
      await assertFails(c.doc('c2').set({ goalId: 'g1', amount: 10_000, at: serverTimestamp(), source: 'auto' }));
      await assertFails(c.doc('c3').set({ goalId: 'g1', amount: 10_000, at: ts('2026-01-01T00:00:00Z'), source: 'manual' }));
      await assertFails(c.doc('c1').update({ amount: 20_000 }));
      await assertSucceeds(c.doc('c1').delete());
    });
  });

  describe('plan limits (§16.3)', () => {
    const rec = { name: 'Kos', amount: 1_200_000, categoryId: 'bills', rule: { freq: 'monthly', day: 1 }, nextDueAt: ts('2026-12-31T17:00:00Z'), active: true, createdAt: serverTimestamp() };
    const future = ts('2099-01-01T00:00:00Z');

    it('Free (no subscription doc): the 2nd goal, 4th recurring and 6th budget are rejected once counted', async () => {
      await seed('users/alice/subscription/usage', { savingsGoals: 1, recurring: 3, budgetCategories: 5 });
      await assertFails(alice().doc('users/alice/goals/g2').set(goal()));
      await assertFails(alice().doc('users/alice/recurring/r4').set(rec));
      await assertFails(alice().doc('users/alice/budgets/health').set({ amount: 100_000 }));
    });

    it('Free below the limit may create', async () => {
      await seed('users/alice/subscription/usage', { savingsGoals: 0, recurring: 2, budgetCategories: 4 });
      await assertSucceeds(alice().doc('users/alice/goals/g1').set(goal()));
      await assertSucceeds(alice().doc('users/alice/recurring/r3').set(rec));
      await assertSucceeds(alice().doc('users/alice/budgets/health').set({ amount: 100_000 }));
    });

    it('paid limits from the server-written doc apply; unlimited is null', async () => {
      await seed('users/alice/subscription/usage', { savingsGoals: 4, recurring: 50, budgetCategories: 9 });
      await seed('users/alice/subscription/current', { plan: 'plus', status: 'active', provider: 'paddle', limits: { savingsGoals: 5, recurring: null, budgetCategories: null }, limitsUntil: future });
      await assertSucceeds(alice().doc('users/alice/goals/g5').set(goal()));
      await assertSucceeds(alice().doc('users/alice/recurring/r51').set(rec));
      await seed('users/alice/subscription/usage', { savingsGoals: 5 });
      await assertFails(alice().doc('users/alice/goals/g6').set(goal()));
    });

    it('lapsed limits (limitsUntil in the past) fall back to Free', async () => {
      await seed('users/alice/subscription/usage', { savingsGoals: 1 });
      await seed('users/alice/subscription/current', { plan: 'premium', status: 'trialing', provider: 'trial', limits: { savingsGoals: null, recurring: null, budgetCategories: null }, limitsUntil: ts('2020-01-01T00:00:00Z') });
      await assertFails(alice().doc('users/alice/goals/g2').set(goal()));
    });

    it('a user cannot write their own subscription or usage', async () => {
      await assertFails(alice().doc('users/alice/subscription/current').set({ plan: 'vip', status: 'active', provider: 'manual', limits: { savingsGoals: null, recurring: null, budgetCategories: null } }));
      await assertFails(alice().doc('users/alice/subscription/usage').set({ savingsGoals: 0 }));
      await seed('users/alice/subscription/current', { plan: 'free', status: 'canceled', provider: 'manual' });
      await assertSucceeds(alice().doc('users/alice/subscription/current').get());
      await assertFails(bob().doc('users/alice/subscription/current').get());
      await assertFails(alice().doc('users/alice/subscription/current').update({ plan: 'vip' }));
    });

    it('archived items are read-only; clients cannot set or clear planArchived', async () => {
      await seed('users/alice/goals/g1', { ...goal(), createdAt: ts('2026-12-01T00:00:00Z'), planArchived: true });
      await seed('users/alice/budgets/food', { amount: 100_000, planArchived: true });
      await seed('users/alice/recurring/r1', { ...rec, createdAt: ts('2026-12-01T00:00:00Z'), planArchived: true });
      await assertFails(alice().doc('users/alice/goals/g1').update({ name: 'X' }));
      await assertFails(alice().doc('users/alice/goals/g1').update({ planArchived: false }));
      await assertFails(alice().doc('users/alice/budgets/food').set({ amount: 200_000 }));
      await assertFails(alice().doc('users/alice/recurring/r1').update({ active: false }));
      await assertFails(alice().collection('users/alice/goalContributions').doc('c1').set({ goalId: 'g1', amount: 10_000, at: serverTimestamp(), source: 'manual' }));
      await assertSucceeds(alice().doc('users/alice/goals/g1').get());
      await assertSucceeds(alice().doc('users/alice/goals/g1').delete()); // the owner may still delete their own data
      await assertFails(alice().doc('users/alice/goals/g2').set(goal({ planArchived: false })));
    });
  });

  describe('server-written collections', () => {
    const alert = { trigger: 'pace', level: 'caution', cycleId: '2026-11-25', vars: { daysLeft: 5 }, createdAt: ts('2026-12-07T05:00:00Z') };

    it('alerts: read + readAt only', async () => {
      await assertFails(alice().doc('users/alice/alerts/k1').set(alert));
      await seed('users/alice/alerts/k1', alert);
      await assertSucceeds(alice().doc('users/alice/alerts/k1').get());
      await assertFails(bob().doc('users/alice/alerts/k1').get());
      await assertSucceeds(alice().doc('users/alice/alerts/k1').update({ readAt: serverTimestamp() }));
      await assertFails(alice().doc('users/alice/alerts/k1').update({ level: 'info' }));
      await assertFails(alice().doc('users/alice/alerts/k1').update({ readAt: ts('2020-01-01T00:00:00Z') }));
      await assertFails(alice().doc('users/alice/alerts/k1').delete());
    });

    it('aiMessages: owner read-only', async () => {
      await seed('users/alice/aiMessages/m1', { role: 'assistant', text: 'Hi', locale: 'en', createdAt: ts('2026-12-07T05:00:00Z') });
      await assertSucceeds(alice().doc('users/alice/aiMessages/m1').get());
      await assertFails(alice().doc('users/alice/aiMessages/m2').set({ role: 'assistant', text: 'x', locale: 'en', createdAt: serverTimestamp() }));
      await assertFails(alice().doc('users/alice/aiMessages/m1').update({ text: 'edited' }));
      await assertFails(alice().doc('users/alice/aiMessages/m1').delete());
    });

    it('fcmTokens: owner write-only', async () => {
      const t = alice().doc('users/alice/fcmTokens/tok123');
      await assertSucceeds(t.set({ createdAt: serverTimestamp(), lastSeenAt: serverTimestamp() }));
      await assertFails(t.get());
      await assertFails(t.set({ createdAt: serverTimestamp(), lastSeenAt: serverTimestamp(), uid: 'bob' }));
      await assertFails(bob().doc('users/alice/fcmTokens/tok999').set({ createdAt: serverTimestamp(), lastSeenAt: serverTimestamp() }));
      await assertSucceeds(t.delete());
    });
  });
});
