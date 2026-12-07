// Ripplewise Cloud Functions (2nd gen, plus one 1st-gen auth trigger). Bundled by esbuild with ../src/engine,
// ../src/lib/ai/notify and the shared loaders inlined; only firebase-admin / firebase-functions stay external.
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp, type DocumentData, type DocumentReference, type Firestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import * as functionsV1 from 'firebase-functions/v1';
import * as logger from 'firebase-functions/logger';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { setGlobalOptions } from 'firebase-functions/v2/options';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { computeSnapshot, dayKey, getCycle } from '../../src/engine';
import type { Snapshot, Trigger } from '../../src/engine/types';
import { renderNotification } from '../../src/lib/ai/notify';
import { loadEngineInputAdmin, type AdminUserData } from '../../src/lib/firebase/admin-load';
import { computeNextTickAt } from '../../src/lib/data/schedule';
import { effectivePlan, limit, LIMITED, SubscriptionSchema, warningAllowed, type Subscription } from '../../src/lib/billing/entitlements';
import { reconcileItems, rulesView } from '../../src/lib/billing/lifecycle';
import { normalize } from '../../src/lib/firebase/schema';
import { autoContributionsDue, dailyReminderDue, dueOccurrences, freshTriggers, milestonesUpTo, needsReschedule, pushAllowed } from './logic';

// Must match the Firestore database location (SETUP.md). Firestore triggers deploy to the database's region.
const REGION = 'asia-southeast2';
setGlobalOptions({ region: REGION, maxInstances: 10 });
initializeApp();
const db = () => getFirestore();
const ts = (ms: number) => Timestamp.fromMillis(ms);
const ALREADY_EXISTS = 6; // gRPC status

async function createOnce(ref: DocumentReference, data: DocumentData): Promise<boolean> {
  try {
    await ref.create(data);
    return true;
  } catch (e) {
    if ((e as { code?: number }).code === ALREADY_EXISTS) return false;
    throw e;
  }
}

/** Data-only web push to every device of the user; prunes tokens FCM reports as dead. */
async function push(uid: string, messages: Array<{ tag: string; title: string; body: string; link: string }>): Promise<boolean> {
  if (!messages.length) return false;
  const tokenDocs = (await db().collection(`users/${uid}/fcmTokens`).get()).docs;
  if (!tokenDocs.length) return false;
  const tokens = tokenDocs.map((d) => d.id);
  const dead = new Set<string>();
  let delivered = false;
  for (const m of messages) {
    const res = await getMessaging().sendEachForMulticast({ tokens, data: m, webpush: { headers: { Urgency: 'high', TTL: '86400' } } });
    res.responses.forEach((r, i) => {
      if (r.success) delivered = true;
      else if (['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(r.error?.code ?? '')) dead.add(tokens[i]);
    });
  }
  await Promise.all([...dead].map((t) => db().doc(`users/${uid}/fcmTokens/${t}`).delete()));
  return delivered;
}

// ---------- plans (§16) ----------

async function loadSubscription(uid: string): Promise<Subscription | null> {
  const snap = await db().doc(`users/${uid}/subscription/current`).get();
  if (!snap.exists) return null;
  const r = SubscriptionSchema.safeParse(normalize(snap.data()));
  if (!r.success) logger.error('invalid subscription doc', { uid, error: r.error.message });
  return r.success ? r.data : null;
}

/**
 * Server side of the plan limits: archives items over the limit of the plan in force (never deletes), restores them
 * when the plan allows, and writes what firestore.rules reads (usage counts, limits, limitsUntil). Idempotent.
 */
async function reconcile(uid: string, now: number) {
  const database = db();
  const sub = await loadSubscription(uid);
  const plan = effectivePlan(sub, now);
  const batch = database.batch();
  let writes = 0;
  const usage: Record<string, number> = {};
  for (const { collection, key } of LIMITED) {
    const docs = (await database.collection(`users/${uid}/${collection}`).get()).docs;
    const items = docs.map((d) => ({
      id: d.id,
      createdAt: (d.get('createdAt') as Timestamp | undefined)?.toMillis() ?? d.createTime.toMillis(),
      archived: d.get('planArchived') === true,
    }));
    const r = reconcileItems(items, limit(plan, key));
    for (const id of r.archive) batch.update(database.doc(`users/${uid}/${collection}/${id}`), { planArchived: true });
    for (const id of r.restore) batch.update(database.doc(`users/${uid}/${collection}/${id}`), { planArchived: FieldValue.delete() });
    writes += r.archive.length + r.restore.length;
    usage[key] = r.active;
  }
  const usageRef = database.doc(`users/${uid}/subscription/usage`);
  const stored = (await usageRef.get()).data() ?? {};
  if (LIMITED.some(({ key }) => stored[key] !== usage[key])) {
    batch.set(usageRef, usage);
    writes++;
  }
  if (sub) {
    const view = rulesView(sub, now);
    const cur = (await database.doc(`users/${uid}/subscription/current`).get()).data() ?? {};
    const until = view.limitsUntil === null ? null : ts(view.limitsUntil);
    const sameUntil = (cur.limitsUntil?.toMillis?.() ?? null) === view.limitsUntil;
    if (JSON.stringify(cur.limits ?? null) !== JSON.stringify(view.limits) || !sameUntil) {
      batch.set(database.doc(`users/${uid}/subscription/current`), { limits: view.limits, limitsUntil: until }, { merge: true });
      writes++;
    }
  }
  if (writes) await batch.commit();
}

/** Store new triggers as alerts (idempotent by key), record milestones, push what is new. */
async function deliver(uid: string, data: AdminUserData, all: Trigger[], snapshot: Snapshot | undefined, now: number) {
  const { profile } = data;
  const plan = effectivePlan(await loadSubscription(uid), now);
  const triggers = all.filter((t) => warningAllowed(plan, t)); // §16.2: Free gets the core money-safety warnings
  const created: Trigger[] = [];
  for (const t of triggers) {
    const isNew = await createOnce(db().doc(`users/${uid}/alerts/${t.key}`), {
      trigger: t.kind,
      level: t.level,
      cycleId: snapshot?.cycle.id ?? dayKey(now, profile.timezone),
      vars: t.vars,
      createdAt: ts(now),
    });
    if (t.kind === 'milestone' && t.subjectId) {
      // Even when the alert already existed: the engine keeps emitting the milestone until it is recorded.
      await db().doc(`users/${uid}/goals/${t.subjectId}`).update({ milestonesHit: FieldValue.arrayUnion(...milestonesUpTo(Number(t.vars.milestone))) });
    }
    if (isNew) created.push(t);
  }
  if (!created.length || !pushAllowed(profile.notify, profile.timezone, now)) return;
  const sent = await push(
    uid,
    created.map((t) => ({
      tag: t.key,
      link: `/${profile.locale}`,
      ...renderNotification(profile.locale, t, { currency: profile.currency, snapshot }),
    })),
  );
  if (sent) await Promise.all(created.map((t) => db().doc(`users/${uid}/alerts/${t.key}`).update({ pushedAt: ts(now) })));
}

async function evaluate(uid: string, now: number) {
  const data = await loadEngineInputAdmin(db(), uid, now);
  if (!data) return;
  const snapshot = computeSnapshot(data.input, now);
  await deliver(uid, data, freshTriggers(snapshot.triggers, data.input.sentAlertKeys), snapshot, now);
}

/** Scheduled pass for one user (ARCHITECTURE §5.2). Always leaves nextTickAt in the future or removed. */
async function tickUser(database: Firestore, uid: string, now: number) {
  const user = database.doc(`users/${uid}`);
  let data = await loadEngineInputAdmin(database, uid, now);
  if (!data) return user.update({ nextTickAt: FieldValue.delete() }); // onboarding unfinished; onProfileWritten re-schedules
  const tz = data.profile.timezone;

  // 1. Recurring auto-log (deterministic ids → safe to re-run) and advance nextDueAt.
  let booked = false;
  for (const r of data.input.recurring) {
    const { dueAts, nextDueAt } = dueOccurrences(r, now, tz);
    if (!dueAts.length) continue;
    for (const due of dueAts) {
      booked =
        (await createOnce(database.doc(`users/${uid}/transactions/rec_${r.id}_${dayKey(due, tz)}`), {
          kind: 'expense',
          amount: r.amount,
          categoryId: r.categoryId,
          occurredAt: ts(due),
          oneTime: false,
          source: 'recurring',
          recurringId: r.id,
          createdAt: ts(now),
        })) || booked;
    }
    await database.doc(`users/${uid}/recurring/${r.id}`).update({ nextDueAt: ts(nextDueAt) });
  }

  // 2. Auto-contributions for this cycle, booked at the pay-day start (one per goal per cycle).
  const cycle = getCycle(data.input.profile, now);
  for (const { goalId, amount } of autoContributionsDue(data.input, cycle)) {
    const goal = data.input.goals.find((g) => g.id === goalId)!;
    const batch = database.batch();
    batch.create(database.doc(`users/${uid}/goalContributions/auto_${goalId}_${cycle.id}`), { goalId, amount, at: ts(cycle.start), source: 'auto' });
    batch.update(database.doc(`users/${uid}/goals/${goalId}`), {
      saved: FieldValue.increment(amount),
      ...(goal.saved + amount >= goal.target ? { completedAt: ts(now) } : {}),
    });
    try {
      await batch.commit();
      booked = true;
    } catch (e) {
      if ((e as { code?: number }).code !== ALREADY_EXISTS) throw e;
    }
  }
  if (booked) data = (await loadEngineInputAdmin(database, uid, now))!;

  // 3. Triggers (pace, income, goals, recurring-due reminders) + daily logging reminder.
  const snapshot = computeSnapshot(data.input, now);
  const triggers = freshTriggers(snapshot.triggers, data.input.sentAlertKeys);
  if (dailyReminderDue(data.profile.notify, tz, now, data.input)) {
    triggers.push({ key: `daily:${dayKey(now, tz)}`, kind: 'daily-reminder', level: 'reminder', vars: {} });
  }
  await deliver(uid, data, triggers, snapshot, now);

  // 4. Next interesting local moment.
  await user.update({ nextTickAt: ts(computeNextTickAt(data.profile, now)) });
}

// ---------- exports ----------

export const onTransactionWritten = onDocumentWritten('users/{uid}/transactions/{id}', async (event) => {
  if (!event.data?.after.exists) return; // deletes cannot cross a threshold
  await evaluate(event.params.uid, Date.now());
});

export const onContributionWritten = onDocumentWritten('users/{uid}/goalContributions/{id}', async (event) => {
  if (!event.data?.after.exists) return;
  await evaluate(event.params.uid, Date.now()); // milestones + goal-at-risk
});

export const onProfileWritten = onDocumentWritten('users/{uid}', async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!after || !needsReschedule(before, after)) return;
  await event.data!.after.ref.update({ nextTickAt: ts(computeNextTickAt(after as Parameters<typeof computeNextTickAt>[0], Date.now())) });
});

export const scheduledTick = onSchedule({ schedule: 'every 15 minutes', timeoutSeconds: 540, memory: '512MiB', retryCount: 0 }, async () => {
  const database = db();
  const started = Date.now();
  let processed = 0;
  // Processed users move to a future nextTickAt, so re-running the same query yields the next page.
  while (Date.now() - started < 480_000) {
    const now = Date.now();
    const page = await database.collection('users').where('nextTickAt', '<=', ts(now)).orderBy('nextTickAt').limit(200).get();
    if (page.empty) break;
    for (let i = 0; i < page.docs.length; i += 20) {
      await Promise.all(
        page.docs.slice(i, i + 20).map((d) =>
          tickUser(database, d.id, now).catch(async (e) => {
            logger.error('tick failed', { uid: d.id, error: String(e) });
            await d.ref.update({ nextTickAt: ts(now + 3_600_000) }).catch(() => undefined); // retry in an hour
          }),
        ),
      );
    }
    processed += page.size;
  }
  logger.info('tick done', { processed, ms: Date.now() - started });
});

/** Plan-limited collections: a create or delete can change what fits (§16.3). */
const onCountChange = (collection: string) =>
  onDocumentWritten(`users/{uid}/${collection}/{id}`, async (event) => {
    if (event.data?.before.exists === event.data?.after.exists) return; // updates (incl. our own archive flags) don't change counts
    await reconcile(event.params.uid, Date.now());
  });
export const onGoalCountChange = onCountChange('goals');
export const onRecurringCountChange = onCountChange('recurring');
export const onBudgetCountChange = onCountChange('budgets');

export const onSubscriptionWritten = onDocumentWritten('users/{uid}/subscription/current', async (event) => {
  if (!event.data?.after.exists) return;
  await reconcile(event.params.uid, Date.now()); // no-op once limits / limitsUntil match
});

/** Trials, grace periods and paid-through windows end without an event: reconcile when the stored limits lapse. */
export const billingSweep = onSchedule({ schedule: 'every 60 minutes', timeoutSeconds: 300, retryCount: 0 }, async () => {
  const now = Date.now();
  const due = await db().collectionGroup('subscription').where('limitsUntil', '<=', ts(now)).limit(500).get();
  for (const d of due.docs) {
    const uid = d.ref.parent.parent!.id;
    await reconcile(uid, now).catch((e) => logger.error('reconcile failed', { uid, error: String(e) }));
  }
  logger.info('billing sweep done', { users: due.size });
});

export const onUserDeleted = functionsV1
  .region(REGION)
  .auth.user()
  .onDelete(async (user) => {
    const database = db();
    await database.recursiveDelete(database.doc(`users/${user.uid}`));
  });
