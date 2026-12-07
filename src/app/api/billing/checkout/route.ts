import { z } from 'zod';
import { effectivePlan } from '@/lib/billing/entitlements';
import { getBillingProvider } from '@/lib/billing/billing.server';
import { readSubscription } from '@/lib/billing/store.server';
import { getAdminDb, HttpError, verifyRequest } from '@/lib/firebase/admin';

const Body = z.object({ plan: z.enum(['plus', 'premium', 'vip']), interval: z.enum(['monthly', 'yearly']) });

/** Hosted-checkout settings for the signed-in user (§16.4). 503 until the owner adds the provider keys (SETUP.md). */
export async function POST(req: Request) {
  try {
    const { uid, email } = await verifyRequest(req);
    const body = Body.safeParse(await req.json().catch(() => null));
    if (!body.success) return Response.json({ error: 'invalid-request' }, { status: 400 });
    const provider = getBillingProvider();
    if (!provider.configured()) return Response.json({ error: 'billing-unavailable' }, { status: 503 });
    const sub = await readSubscription(getAdminDb(), uid);
    // An existing paid subscription changes plan instead of buying a second one.
    if (sub?.provider === 'paddle' && sub.subscriptionId && effectivePlan(sub, Date.now()) !== 'free' && sub.status !== 'canceled') {
      return Response.json({ error: 'has-subscription' }, { status: 409 });
    }
    return Response.json(provider.checkout({ uid, email, ...body.data }));
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    console.error('billing/checkout failed', e);
    return Response.json({ error: 'internal' }, { status: 500 });
  }
}
