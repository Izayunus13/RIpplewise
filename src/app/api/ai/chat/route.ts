import { z } from 'zod';
import { hasLocale } from 'next-intl';
import { routing } from '@/i18n/routing';
import type { Locale } from '@/i18n/locales';
import { answer } from '@/lib/ai/chat.server';
import { getProvider, type LlmTurn } from '@/lib/ai/provider';
import { getAdminDb, HttpError, loadEngineInputAdmin, verifyRequest } from '@/lib/firebase/admin';
import { dayKey } from '@/engine';
import { aiPerDay, effectivePlan } from '@/lib/billing/entitlements';
import { readSubscription } from '@/lib/billing/store.server';

const Body = z.object({
  message: z.string().trim().min(1).max(500),
  locale: z.string().refine((l) => hasLocale(routing.locales, l)),
});

const LIMIT_PER_HOUR = 30; // burst/abuse guard on top of the daily plan quota (§16.2, src/config/plans.ts)
const HOUR = 3_600_000;
const HISTORY_TURNS = 6;

type Db = ReturnType<typeof getAdminDb>;

type Quota = { ok: true } | { ok: false; retryAfter: number; reason: 'burst' } | { ok: false; reason: 'plan-limit'; limit: number };

/** Daily plan quota (user's local day) + a fixed one-hour burst window, in one transaction. */
function consumeQuota(db: Db, uid: string, now: number, perDay: number, today: string): Promise<Quota> {
  const ref = db.doc(`users/${uid}/rateLimits/ai`);
  return db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data() as { windowStart?: number; count?: number; day?: string; dayCount?: number } | undefined;
    const dayCount = d?.day === today ? (d.dayCount ?? 0) : 0;
    if (dayCount >= perDay) return { ok: false, reason: 'plan-limit', limit: perDay } as const;
    const fresh = !d?.windowStart || now - d.windowStart >= HOUR;
    const windowStart = fresh ? now : (d.windowStart as number);
    const count = fresh ? 0 : (d.count ?? 0);
    if (count >= LIMIT_PER_HOUR) return { ok: false, reason: 'burst', retryAfter: Math.ceil((windowStart + HOUR - now) / 1000) } as const;
    tx.set(ref, { windowStart, count: count + 1, day: today, dayCount: dayCount + 1 });
    return { ok: true } as const;
  });
}

async function loadHistory(db: Db, uid: string): Promise<LlmTurn[]> {
  const snap = await db.collection(`users/${uid}/aiMessages`).orderBy('createdAt', 'desc').limit(HISTORY_TURNS).get();
  const turns = snap.docs.reverse().map((d) => ({ role: d.get('role') as LlmTurn['role'], text: String(d.get('text') ?? '') }));
  while (turns[0]?.role === 'assistant') turns.shift(); // the conversation sent to the model starts with the user
  return turns;
}

export async function POST(req: Request) {
  try {
    const { uid } = await verifyRequest(req);
    const body = Body.safeParse(await req.json().catch(() => null));
    if (!body.success) return Response.json({ error: 'invalid-request' }, { status: 400 });
    const locale = body.data.locale as Locale;
    const now = Date.now();
    const db = getAdminDb();

    const [sub, profile] = await Promise.all([readSubscription(db, uid), db.doc(`users/${uid}`).get()]);
    const tz = (profile.get('timezone') as string | undefined) ?? 'UTC';
    const plan = effectivePlan(sub, now);
    const quota = await consumeQuota(db, uid, now, aiPerDay(plan), dayKey(now, tz));
    if (!quota.ok && quota.reason === 'plan-limit') return Response.json({ error: 'plan-limit', limit: quota.limit, plan }, { status: 429 });
    if (!quota.ok) return Response.json({ retryAfter: quota.retryAfter }, { status: 429, headers: { 'Retry-After': String(quota.retryAfter) } });

    const [data, history] = await Promise.all([loadEngineInputAdmin(db, uid, now), loadHistory(db, uid)]);
    if (!data) return Response.json({ error: 'onboarding-incomplete' }, { status: 409 });

    const result = await answer({ data, now, locale, message: body.data.message, history, provider: getProvider(), signal: req.signal });

    const messages = db.collection(`users/${uid}/aiMessages`);
    const batch = db.batch();
    batch.set(messages.doc(), { role: 'user', text: body.data.message, locale, createdAt: new Date(now) });
    batch.set(messages.doc(), {
      role: 'assistant',
      text: result.text.slice(0, 4000),
      locale,
      mood: result.mood,
      ...(result.intent && { intent: result.intent }),
      createdAt: new Date(now + 1),
    });
    await batch.commit();

    return Response.json({ text: result.text, source: result.source, mood: result.mood });
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    console.error('ai/chat failed', e);
    return Response.json({ error: 'internal' }, { status: 500 });
  }
}
