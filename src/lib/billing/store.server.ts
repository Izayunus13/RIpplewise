import 'server-only';
// Server-only writes of users/{uid}/subscription/current (§16.3: never written by the client).
import { Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { normalize } from '@/lib/firebase/schema';
import { SubscriptionSchema, type Subscription } from './entitlements';
import { applyEvent, rulesView, type BillingEvent } from './lifecycle';

const INSTANTS = ['currentPeriodEnd', 'trialEndsAt', 'graceEndsAt', 'lastEventAt', 'updatedAt'] as const;

const subRef = (db: Firestore, uid: string) => db.doc(`users/${uid}/subscription/current`);

export function parseSubscription(data: unknown): Subscription | null {
  if (!data) return null;
  const r = SubscriptionSchema.safeParse(normalize(data));
  return r.success ? r.data : null;
}

/** Firestore shape: instants as Timestamps, plus the limits firestore.rules reads (see rulesView). */
function toStored(sub: Subscription, now: number) {
  const out: Record<string, unknown> = { ...sub };
  for (const k of INSTANTS) if (sub[k] !== undefined) out[k] = Timestamp.fromMillis(sub[k] as number);
  if (sub.paidThrough) out.paidThrough = { plan: sub.paidThrough.plan, until: Timestamp.fromMillis(sub.paidThrough.until) };
  const view = rulesView(sub, now);
  out.limits = view.limits;
  out.limitsUntil = view.limitsUntil === null ? null : Timestamp.fromMillis(view.limitsUntil);
  return out;
}

export async function readSubscription(db: Firestore, uid: string, tx?: Transaction): Promise<Subscription | null> {
  const snap = tx ? await tx.get(subRef(db, uid)) : await subRef(db, uid).get();
  return parseSubscription(snap.data());
}

/** Read-modify-write in a transaction; `change` returns null to leave the doc as it is. */
export async function updateSubscription<T>(
  db: Firestore,
  uid: string,
  now: number,
  change: (sub: Subscription | null) => { sub: Subscription | null; result: T },
): Promise<T> {
  return db.runTransaction(async (tx) => {
    const { sub, result } = change(await readSubscription(db, uid, tx));
    if (sub) tx.set(subRef(db, uid), toStored(sub, now));
    return result;
  });
}

export type WebhookOutcome = 'applied' | 'duplicate' | 'stale' | 'ignored' | 'unknown-user';

/**
 * Applies a verified provider event once (event ids are stored in billingEvents/, server-only). Subscription ids are
 * linked to users in billingLinks/ so refunds, which carry no custom data, find their user.
 */
export async function applyWebhook(db: Firestore, ev: BillingEvent, now: number): Promise<WebhookOutcome> {
  if (ev.type === 'ignored') return 'ignored';
  const eventRef = db.doc(`billingEvents/${ev.id}`);
  const linkRef = db.doc(`billingLinks/${ev.subscriptionId}`);
  return db.runTransaction(async (tx) => {
    const [seen, link] = await Promise.all([tx.get(eventRef), tx.get(linkRef)]);
    if (seen.exists) return 'duplicate';
    const uid = ev.uid ?? (link.get('uid') as string | undefined);
    if (!uid) return 'unknown-user';
    const current = await readSubscription(db, uid, tx);
    const next = applyEvent(current, ev, now);
    tx.create(eventRef, { type: ev.type, uid, at: Timestamp.fromMillis(now) });
    if (!next) return 'stale';
    tx.set(subRef(db, uid), toStored(next, now));
    if (!link.exists) tx.set(linkRef, { uid });
    return 'applied';
  });
}
