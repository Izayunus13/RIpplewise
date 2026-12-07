import 'server-only';
// Paddle Billing adapter (DECISIONS P1). Facts used, from developer.paddle.com (checked 2026-12-07):
// - API: https://api.paddle.com | https://sandbox-api.paddle.com, `Authorization: Bearer <key>`, `Paddle-Version: 1`.
// - Webhooks: header `Paddle-Signature: ts=<unix>;h1=<hex>` (several h1 during secret rotation);
//   h1 = HMAC-SHA256(secret, `${ts}:${rawBody}`), hex. Envelope { event_id, event_type, occurred_at, data }.
// - Subscription: status active|canceled|past_due|paused|trialing, customer_id, custom_data, items[].price.id,
//   current_billing_period.ends_at, scheduled_change.action = cancel|pause|resume.
// - Adjustment: action refund|credit|chargeback…, status pending_approval|approved|rejected|reversed, subscription_id.
// - PATCH /subscriptions/{id} { items: [{ price_id, quantity }], proration_billing_mode };
//   POST /subscriptions/{id}/cancel { effective_from: next_billing_period };
//   POST /customers/{id}/portal-sessions { subscription_ids } → data.urls.general.overview.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { PLAN_IDS, type Interval, type PlanId } from '@/config/plans';
import type { BillingEvent } from './lifecycle';
import { WebhookError, type BillingProvider, type ChangeTiming } from './provider';

type PaidPlan = Exclude<PlanId, 'free'>;
const INTERVALS: Interval[] = ['monthly', 'yearly'];
/** Signature age we accept. Replays inside it are harmless: events are applied once per event_id. */
const TOLERANCE_S = 60;

const env = (k: string) => process.env[k]?.trim() || undefined;
const priceEnv = (plan: PaidPlan, interval: Interval) => `PADDLE_PRICE_${plan.toUpperCase()}_${interval.toUpperCase()}`;
const priceId = (plan: PaidPlan, interval: Interval) => env(priceEnv(plan, interval));

function planFromPrice(id: string | undefined): { plan: PaidPlan; interval: Interval } | null {
  if (!id) return null;
  for (const plan of PLAN_IDS.filter((p): p is PaidPlan => p !== 'free')) {
    for (const interval of INTERVALS) if (priceId(plan, interval) === id) return { plan, interval };
  }
  return null;
}

/** Exported for tests: verifies `ts=…;h1=…` against the raw body. */
export function verifyPaddleSignature(rawBody: string, header: string | null, secret: string, nowMs: number): void {
  if (!header) throw new WebhookError('missing signature');
  const parts = header.split(';').map((p) => p.split('=') as [string, string]);
  const tsPart = parts.find(([k]) => k === 'ts')?.[1];
  const h1s = parts.filter(([k]) => k === 'h1').map(([, v]) => v);
  if (!tsPart || !h1s.length || !/^\d+$/.test(tsPart)) throw new WebhookError('malformed signature');
  if (Math.abs(nowMs / 1000 - Number(tsPart)) > TOLERANCE_S) throw new WebhookError('stale signature');
  const expected = Buffer.from(createHmac('sha256', secret).update(`${tsPart}:${rawBody}`).digest('hex'));
  const ok = h1s.some((h) => {
    const got = Buffer.from(h);
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
  if (!ok) throw new WebhookError('bad signature');
}

type PaddleSubscription = {
  id: string;
  status: 'active' | 'canceled' | 'past_due' | 'paused' | 'trialing';
  customer_id: string;
  custom_data?: { uid?: unknown } | null;
  items?: Array<{ price?: { id?: string } }>;
  current_billing_period?: { ends_at?: string } | null;
  scheduled_change?: { action?: string } | null;
};
type PaddleAdjustment = { action?: string; status?: string; subscription_id?: string | null; custom_data?: { uid?: unknown } | null };

/** Exported for tests: maps a verified Paddle envelope to our event. */
export function mapPaddleEvent(body: { event_id: string; event_type: string; occurred_at: string; data: unknown }): BillingEvent {
  const id = body.event_id;
  const occurredAt = Date.parse(body.occurred_at);
  if (!id || Number.isNaN(occurredAt)) throw new WebhookError('malformed event');

  if (body.event_type.startsWith('subscription.')) {
    const s = body.data as PaddleSubscription;
    const mapped = planFromPrice(s.items?.[0]?.price?.id);
    if (!mapped) return { type: 'ignored', id }; // a product that is not one of our plans
    const end = s.current_billing_period?.ends_at ? Date.parse(s.current_billing_period.ends_at) : undefined;
    return {
      type: 'subscription',
      id,
      occurredAt,
      ...(typeof s.custom_data?.uid === 'string' && { uid: s.custom_data.uid }),
      customerId: s.customer_id,
      subscriptionId: s.id,
      plan: mapped.plan,
      interval: mapped.interval,
      status: s.status,
      ...(end !== undefined && !Number.isNaN(end) && { currentPeriodEnd: end }),
      cancelAtPeriodEnd: s.scheduled_change?.action === 'cancel',
    };
  }
  if (body.event_type === 'adjustment.created' || body.event_type === 'adjustment.updated') {
    const a = body.data as PaddleAdjustment;
    // Live refunds are created pending approval; only an approved refund reverts the plan (§16.5).
    if (a.action === 'refund' && a.status === 'approved' && a.subscription_id) {
      return { type: 'refund', id, occurredAt, subscriptionId: a.subscription_id };
    }
  }
  return { type: 'ignored', id };
}

export function paddleProvider(): BillingProvider {
  const live = env('PADDLE_ENV') === 'production';
  const base = live ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com';

  async function api<T>(path: string, method: 'POST' | 'PATCH', body: unknown): Promise<T> {
    const res = await fetch(base + path, {
      method,
      headers: { Authorization: `Bearer ${env('PADDLE_API_KEY')}`, 'Content-Type': 'application/json', 'Paddle-Version': '1' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Paddle ${method} ${path} → ${res.status} ${(await res.text()).slice(0, 300)}`);
    return (await res.json()) as T;
  }

  return {
    id: 'paddle',
    configured: () =>
      Boolean(env('PADDLE_API_KEY') && env('PADDLE_WEBHOOK_SECRET') && env('PADDLE_CLIENT_TOKEN')) &&
      PLAN_IDS.every((p) => p === 'free' || INTERVALS.every((i) => priceId(p, i))),

    checkout({ uid, email, plan, interval }) {
      const price = priceId(plan, interval);
      if (!price) throw new Error(`${priceEnv(plan, interval)} is not set`);
      return {
        provider: 'paddle',
        environment: live ? 'production' : 'sandbox',
        clientToken: env('PADDLE_CLIENT_TOKEN')!,
        priceId: price,
        customData: { uid }, // copied to the subscription, so webhooks know the user
        ...(email && { email }),
      };
    },

    parseWebhook(rawBody, headers, now) {
      const secret = env('PADDLE_WEBHOOK_SECRET');
      if (!secret) throw new WebhookError('webhook secret not configured');
      verifyPaddleSignature(rawBody, headers.get('paddle-signature'), secret, now);
      let body: Parameters<typeof mapPaddleEvent>[0];
      try {
        body = JSON.parse(rawBody);
      } catch {
        throw new WebhookError('invalid json');
      }
      return mapPaddleEvent(body);
    },

    async changePlan(subscriptionId, plan, interval, timing: ChangeTiming) {
      const price = priceId(plan, interval);
      if (!price) throw new Error(`${priceEnv(plan, interval)} is not set`);
      await api(`/subscriptions/${subscriptionId}`, 'PATCH', {
        items: [{ price_id: price, quantity: 1 }],
        proration_billing_mode: timing === 'now' ? 'prorated_immediately' : 'full_next_billing_period',
      });
    },

    async cancel(subscriptionId) {
      await api(`/subscriptions/${subscriptionId}/cancel`, 'POST', { effective_from: 'next_billing_period' });
    },

    async portalUrl(customerId, subscriptionId) {
      const r = await api<{ data: { urls: { general: { overview: string } } } }>(`/customers/${customerId}/portal-sessions`, 'POST', {
        ...(subscriptionId && { subscription_ids: [subscriptionId] }),
      });
      return r.data.urls.general.overview;
    },
  };
}
