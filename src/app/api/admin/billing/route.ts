import { z } from 'zod';
import { effectivePlan } from '@/lib/billing/entitlements';
import { extendTrial, grantPlan } from '@/lib/billing/lifecycle';
import { readSubscription, updateSubscription } from '@/lib/billing/store.server';
import { adminAuth, getAdminDb, HttpError, verifyRequest } from '@/lib/firebase/admin';

const Target = z.object({ email: z.string().email().optional(), uid: z.string().min(1).max(128).optional() }).refine((t) => t.email || t.uid);
const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('view'), target: Target }),
  z.object({ action: z.literal('grant'), target: Target, plan: z.enum(['free', 'plus', 'premium', 'vip']), days: z.number().int().min(1).max(3650).nullable() }),
  z.object({ action: z.literal('extend-trial'), target: Target, days: z.number().int().min(1).max(90) }),
]);

/** §16.7 admin tools: requires the `admin` custom claim. Grants are provider "manual"; Paddle subscriptions are untouched. */
export async function POST(req: Request) {
  try {
    const { admin } = await verifyRequest(req);
    if (!admin) return Response.json({ error: 'forbidden' }, { status: 403 });
    const body = Body.safeParse(await req.json().catch(() => null));
    if (!body.success) return Response.json({ error: 'invalid-request' }, { status: 400 });
    const t = body.data.target;
    const user = await (t.uid ? adminAuth().getUser(t.uid) : adminAuth().getUserByEmail(t.email!)).catch(() => null);
    if (!user) return Response.json({ error: 'user-not-found' }, { status: 404 });
    const db = getAdminDb();
    const now = Date.now();

    if (body.data.action === 'grant') {
      const { plan, days } = body.data;
      await updateSubscription(db, user.uid, now, (sub) => ({ sub: grantPlan(sub, plan, days, now), result: null }));
    } else if (body.data.action === 'extend-trial') {
      const { days } = body.data;
      await updateSubscription(db, user.uid, now, (sub) => ({ sub: extendTrial(sub, days, now), result: null }));
    }
    const sub = await readSubscription(db, user.uid);
    const usage = (await db.doc(`users/${user.uid}/subscription/usage`).get()).data() ?? null;
    return Response.json({ uid: user.uid, email: user.email ?? null, plan: effectivePlan(sub, now), subscription: sub, usage });
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    console.error('admin/billing failed', e);
    return Response.json({ error: 'internal' }, { status: 500 });
  }
}
