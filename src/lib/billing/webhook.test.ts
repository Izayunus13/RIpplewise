// §16.9 webhook tests with sandbox-shaped Paddle events: signature, mapping, and the idempotent Firestore write
// (the last part needs the Firestore emulator: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npx vitest run src/lib/billing).
import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { effectivePlan } from './entitlements';
import { mapPaddleEvent, verifyPaddleSignature } from './paddle.server';
import { WebhookError } from './provider';

const SECRET = 'pdl_ntfset_test_secret';
const NOW = Date.UTC(2026, 11, 7, 12);
const DAY = 86_400_000;
const sign = (body: string, tsSec = Math.floor(NOW / 1000), secret = SECRET) =>
  `ts=${tsSec};h1=${createHmac('sha256', secret).update(`${tsSec}:${body}`).digest('hex')}`;

const PRICES = {
  PADDLE_PRICE_PLUS_MONTHLY: 'pri_plus_m',
  PADDLE_PRICE_PLUS_YEARLY: 'pri_plus_y',
  PADDLE_PRICE_PREMIUM_MONTHLY: 'pri_prem_m',
  PADDLE_PRICE_PREMIUM_YEARLY: 'pri_prem_y',
  PADDLE_PRICE_VIP_MONTHLY: 'pri_vip_m',
  PADDLE_PRICE_VIP_YEARLY: 'pri_vip_y',
};
beforeAll(() => Object.assign(process.env, PRICES));

let seq = 0;
function subEvent(type: string, over: { status?: string; price?: string; cancel?: boolean; at?: number; uid?: string | null } = {}) {
  seq++;
  return {
    event_id: `evt_${seq}`,
    event_type: type,
    occurred_at: new Date(over.at ?? NOW + seq).toISOString(),
    notification_id: `ntf_${seq}`,
    data: {
      id: 'sub_01',
      status: over.status ?? 'active',
      customer_id: 'ctm_01',
      custom_data: over.uid === null ? null : { uid: over.uid ?? 'alice' },
      items: [{ status: 'active', price: { id: over.price ?? 'pri_plus_m', billing_cycle: { interval: 'month', frequency: 1 } } }],
      current_billing_period: { starts_at: new Date(NOW).toISOString(), ends_at: new Date(NOW + 30 * DAY).toISOString() },
      scheduled_change: over.cancel ? { action: 'cancel', effective_at: new Date(NOW + 30 * DAY).toISOString(), resume_at: null } : null,
    },
  };
}
const refundEvent = (status = 'approved') => ({
  event_id: `evt_r${++seq}`,
  event_type: 'adjustment.created',
  occurred_at: new Date(NOW + seq).toISOString(),
  data: { id: 'adj_1', action: 'refund', status, transaction_id: 'txn_1', subscription_id: 'sub_01', customer_id: 'ctm_01', type: 'full' },
});

describe('Paddle signature', () => {
  const body = JSON.stringify(subEvent('subscription.created'));
  it('accepts a valid signature', () => expect(() => verifyPaddleSignature(body, sign(body), SECRET, NOW)).not.toThrow());
  it('accepts any matching h1 during secret rotation', () => {
    const header = `${sign(body, undefined, 'old_secret')};h1=${sign(body).split('h1=')[1]}`;
    expect(() => verifyPaddleSignature(body, header, SECRET, NOW)).not.toThrow();
  });
  it('rejects a tampered body', () => expect(() => verifyPaddleSignature(body + ' ', sign(body), SECRET, NOW)).toThrow(WebhookError));
  it('rejects the wrong secret', () => expect(() => verifyPaddleSignature(body, sign(body, undefined, 'other'), SECRET, NOW)).toThrow(WebhookError));
  it('rejects a stale timestamp', () => expect(() => verifyPaddleSignature(body, sign(body, Math.floor(NOW / 1000) - 3600), SECRET, NOW)).toThrow(WebhookError));
  it('rejects missing or malformed headers', () => {
    expect(() => verifyPaddleSignature(body, null, SECRET, NOW)).toThrow(WebhookError);
    expect(() => verifyPaddleSignature(body, 'h1=abc', SECRET, NOW)).toThrow(WebhookError);
  });
});

describe('Paddle event mapping', () => {
  it('maps a subscription to plan, interval, period end and uid', () => {
    const ev = mapPaddleEvent(subEvent('subscription.created', { price: 'pri_prem_y' }));
    expect(ev).toMatchObject({ type: 'subscription', plan: 'premium', interval: 'yearly', uid: 'alice', subscriptionId: 'sub_01', customerId: 'ctm_01', currentPeriodEnd: NOW + 30 * DAY, cancelAtPeriodEnd: false });
  });
  it('scheduled cancel → cancelAtPeriodEnd', () => {
    expect(mapPaddleEvent(subEvent('subscription.updated', { cancel: true }))).toMatchObject({ cancelAtPeriodEnd: true, status: 'active' });
  });
  it('unknown price → ignored', () => expect(mapPaddleEvent(subEvent('subscription.created', { price: 'pri_other' })).type).toBe('ignored'));
  it('only approved refunds count', () => {
    expect(mapPaddleEvent(refundEvent('approved'))).toMatchObject({ type: 'refund', subscriptionId: 'sub_01' });
    expect(mapPaddleEvent(refundEvent('pending_approval')).type).toBe('ignored');
  });
  it('other events are ignored', () => expect(mapPaddleEvent({ event_id: 'evt_x', event_type: 'transaction.paid', occurred_at: new Date(NOW).toISOString(), data: {} }).type).toBe('ignored'));
});

// Idempotent application against the Firestore emulator.
describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)('applyWebhook (Firestore emulator)', async () => {
  const { initializeApp, deleteApp } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const { applyWebhook, readSubscription } = await import('./store.server');
  const app = initializeApp({ projectId: 'demo-ripplewise-billing' }, 'billing-test');
  const db = getFirestore(app);
  const apply = (e: Parameters<typeof mapPaddleEvent>[0]) => applyWebhook(db, mapPaddleEvent(e), NOW);

  beforeEach(async () => {
    await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-ripplewise-billing/databases/(default)/documents`, { method: 'DELETE' });
  });
  afterAll(() => deleteApp(app));

  it('success: created → Plus, with rules limits written', async () => {
    expect(await apply(subEvent('subscription.created'))).toBe('applied');
    const sub = await readSubscription(db, 'alice');
    expect(effectivePlan(sub, NOW)).toBe('plus');
    const raw = (await db.doc('users/alice/subscription/current').get()).data()!;
    expect(raw.limits).toEqual({ savingsGoals: 5, recurring: null, budgetCategories: null });
  });

  it('duplicate event id is applied once', async () => {
    const e = subEvent('subscription.created');
    expect(await apply(e)).toBe('applied');
    expect(await apply(e)).toBe('duplicate');
  });

  it('payment failed → grace, then cancel → Free; data path keeps the link for refunds', async () => {
    await apply(subEvent('subscription.created'));
    expect(await apply(subEvent('subscription.past_due', { status: 'past_due' }))).toBe('applied');
    let sub = await readSubscription(db, 'alice');
    expect(sub?.status).toBe('past_due');
    expect(effectivePlan(sub, NOW + DAY)).toBe('plus');
    expect(effectivePlan(sub, NOW + 6 * DAY)).toBe('free');
    await apply(subEvent('subscription.canceled', { status: 'canceled' }));
    sub = await readSubscription(db, 'alice');
    expect(effectivePlan(sub, NOW)).toBe('free');
  });

  it('cancel at period end keeps access', async () => {
    await apply(subEvent('subscription.created'));
    await apply(subEvent('subscription.updated', { cancel: true }));
    const sub = await readSubscription(db, 'alice');
    expect(sub?.cancelAtPeriodEnd).toBe(true);
    expect(effectivePlan(sub, NOW + DAY)).toBe('plus');
  });

  it('refund (no custom data) finds the user through the subscription link and reverts to Free', async () => {
    await apply(subEvent('subscription.created'));
    expect(await apply(refundEvent())).toBe('applied');
    const sub = await readSubscription(db, 'alice');
    expect(sub?.status).toBe('refunded');
    expect(effectivePlan(sub, NOW)).toBe('free');
  });

  it('events for an unknown user change nothing', async () => {
    expect(await apply(refundEvent())).toBe('unknown-user');
  });

  it('an older event arriving late is ignored', async () => {
    await apply(subEvent('subscription.updated', { at: NOW + 10 * DAY }));
    expect(await apply(subEvent('subscription.canceled', { status: 'canceled', at: NOW + DAY }))).toBe('stale');
    expect(effectivePlan(await readSubscription(db, 'alice'), NOW)).toBe('plus');
  });
});
