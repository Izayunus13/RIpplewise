import { z } from 'zod';
import { planRank } from '@/config/plans';
import { effectivePlan } from '@/lib/billing/entitlements';
import { startTrial } from '@/lib/billing/lifecycle';
import { getBillingProvider } from '@/lib/billing/billing.server';
import { readSubscription, updateSubscription } from '@/lib/billing/store.server';
import { getAdminDb, HttpError, verifyRequest } from '@/lib/firebase/admin';

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('trial') }),
  z.object({ action: z.literal('change'), plan: z.enum(['plus', 'premium', 'vip']), interval: z.enum(['monthly', 'yearly']) }),
  z.object({ action: z.literal('cancel') }),
  z.object({ action: z.literal('portal') }),
]);

/** Self-service plan actions (§16.5 / §16.6). Plan state itself changes only when the provider's webhook confirms. */
export async function POST(req: Request) {
  try {
    const { uid } = await verifyRequest(req);
    const body = Body.safeParse(await req.json().catch(() => null));
    if (!body.success) return Response.json({ error: 'invalid-request' }, { status: 400 });
    const db = getAdminDb();
    const now = Date.now();

    if (body.data.action === 'trial') {
      const result = await updateSubscription(db, uid, now, (sub) => {
        const r = startTrial(sub, now);
        return { sub: r.ok ? r.sub : null, result: r };
      });
      return result.ok ? Response.json({ ok: true }) : Response.json({ error: result.reason }, { status: 409 });
    }

    const sub = await readSubscription(db, uid);
    if (sub?.provider !== 'paddle' || !sub.subscriptionId || !sub.customerId) return Response.json({ error: 'no-subscription' }, { status: 409 });
    const provider = getBillingProvider();
    if (!provider.configured()) return Response.json({ error: 'billing-unavailable' }, { status: 503 });

    switch (body.data.action) {
      case 'portal':
        return Response.json({ url: await provider.portalUrl(sub.customerId, sub.subscriptionId) });
      case 'cancel':
        await provider.cancel(sub.subscriptionId);
        return Response.json({ ok: true });
      case 'change': {
        if (sub.status === 'past_due') return Response.json({ error: 'past-due' }, { status: 409 });
        const { plan, interval } = body.data;
        const current = effectivePlan(sub, now);
        // Upgrades (and monthly → yearly on the same plan) start now, prorated; downgrades at the next renewal.
        const up = planRank(plan) > planRank(current) || (plan === current && interval === 'yearly' && sub.interval !== 'yearly');
        await provider.changePlan(sub.subscriptionId, plan, interval, up ? 'now' : 'period-end');
        return Response.json({ ok: true, timing: up ? 'now' : 'period-end' });
      }
    }
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    console.error('billing/manage failed', e);
    return Response.json({ error: 'internal' }, { status: 500 });
  }
}
