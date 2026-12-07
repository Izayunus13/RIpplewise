import { z } from 'zod';
import { hasLocale } from 'next-intl';
import { routing } from '@/i18n/routing';
import type { Locale } from '@/i18n/locales';
import { answer } from '@/lib/ai/chat.server';
import { getProvider, type LlmTurn } from '@/lib/ai/provider';
import { getAdminDb, HttpError, loadEngineInputAdmin, verifyRequest } from '@/lib/firebase/admin';

const Body = z.object({
  message: z.string().trim().min(1).max(500),
  locale: z.string().refine((l) => hasLocale(routing.locales, l)),
});

const LIMIT_PER_HOUR = 30; // abuse/cost guard; plan quotas come from src/config/plans.ts (§16)
const HOUR = 3_600_000;
const HISTORY_TURNS = 6;

type Db = ReturnType<typeof getAdminDb>;

/** Fixed one-hour window per user; returns seconds to wait, or 0 when the message may go through. */
function consumeQuota(db: Db, uid: string, now: number): Promise<number> {
  const ref = db.doc(`users/${uid}/rateLimits/ai`);
  return db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data() as { windowStart?: number; count?: number } | undefined;
    const fresh = !d?.windowStart || now - d.windowStart >= HOUR;
    const windowStart = fresh ? now : (d.windowStart as number);
    const count = fresh ? 0 : (d.count ?? 0);
    if (count >= LIMIT_PER_HOUR) return Math.ceil((windowStart + HOUR - now) / 1000);
    tx.set(ref, { windowStart, count: count + 1 });
    return 0;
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

    const retryAfter = await consumeQuota(db, uid, now);
    if (retryAfter) return Response.json({ retryAfter }, { status: 429, headers: { 'Retry-After': String(retryAfter) } });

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
