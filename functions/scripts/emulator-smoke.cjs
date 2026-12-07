/* eslint-disable @typescript-eslint/no-require-imports -- a plain CommonJS node script */
// E2E smoke for the Functions on the emulators (build first: npm --prefix functions run build). Run from the repo root:
//   npx firebase emulators:exec --only firestore,functions,auth --project demo-ripplewise "node functions/scripts/emulator-smoke.cjs"
const { createRequire } = require('node:module');
const root = process.argv[2] ?? require('node:path').resolve(__dirname, '../..');
const req = createRequire(root + '/functions/package.json');
const { getFirestore, Timestamp, FieldValue } = req('firebase-admin/firestore');
const assert = require('node:assert/strict');

const fns = req(root + '/functions/lib/index.js'); // initializes the default Admin app (GCLOUD_PROJECT from emulators:exec)
const db = getFirestore();
const ts = (ms) => Timestamp.fromMillis(ms);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, label, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await sleep(500); }
  throw new Error('timeout: ' + label);
}
const now = Date.now();
const profile = { locale: 'en', currency: 'IDR', timezone: 'Asia/Jakarta', timezoneSource: 'auto', payDay: 1, income: 1_000_000,
  notify: { enabled: true, dailyTime: '20:00', quietStart: '22:00', quietEnd: '07:00' }, onboarding: { step: 'done', done: true } };
// cycle id for payDay 1 in Asia/Jakarta
const local = new Date(now + 7 * 3600e3);
const cycleId = `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, '0')}-01`;

(async () => {
  // --- triggers: onProfileWritten, onTransactionWritten, onContributionWritten
  await db.doc('users/u1').set(profile);
  const p = await waitFor(async () => (await db.doc('users/u1').get()).get('nextTickAt'), 'nextTickAt set by onProfileWritten');
  assert(p.toMillis() > now && p.toMillis() <= now + 24 * 3600e3, 'nextTickAt within 24h');
  console.log('ok onProfileWritten → nextTickAt', p.toDate().toISOString());

  await db.doc('users/u1/budgets/food').set({ amount: 100_000 });
  await db.doc('users/u1/transactions/t1').set({ kind: 'expense', amount: 120_000, categoryId: 'food', occurredAt: ts(now), oneTime: false, source: 'manual', createdAt: ts(now) });
  const key = `${cycleId}:category:alert:food`;
  const alert = await waitFor(async () => { const s = await db.doc(`users/u1/alerts/${key}`).get(); return s.exists && s.data(); }, 'category alert');
  assert.equal(alert.trigger, 'category'); assert.equal(alert.level, 'alert'); assert.equal(alert.vars.percent, 120);
  console.log('ok onTransactionWritten → alert', key);
  const ids = (await db.collection('users/u1/alerts').listDocuments()).map((d) => d.id);
  console.log('   all alerts:', ids.join(' | '));

  // second write: no duplicate alert, same count
  await db.doc('users/u1/transactions/t2').set({ kind: 'expense', amount: 1_000, categoryId: 'food', occurredAt: ts(now), oneTime: false, source: 'manual', createdAt: ts(now) });
  await sleep(4000);
  const ids2 = (await db.collection('users/u1/alerts').listDocuments()).map((d) => d.id).filter((id) => id.includes(':category:'));
  assert.equal(ids2.filter((i) => i === key).length, 1);
  console.log('ok dedupe: category alerts', ids2.length);

  await db.doc('users/u1/goals/g1').set({ name: 'Laptop', icon: 'laptop', target: 1_000_000, saved: 0, startingAmount: 0, priority: 1, milestonesHit: [], createdAt: ts(now) });
  const b = db.batch();
  b.set(db.doc('users/u1/goalContributions/c1'), { goalId: 'g1', amount: 500_000, at: ts(now), source: 'manual' });
  b.update(db.doc('users/u1/goals/g1'), { saved: FieldValue.increment(500_000) });
  await b.commit();
  const mKey = `${cycleId}:milestone:info:g1:50`;
  await waitFor(async () => (await db.doc(`users/u1/alerts/${mKey}`).get()).exists, 'milestone alert');
  const hit = await waitFor(async () => { const h = (await db.doc('users/u1/goals/g1').get()).get('milestonesHit'); return h.length ? h : null; }, 'milestonesHit');
  assert.deepEqual(hit, [25, 50]);
  console.log('ok onContributionWritten → milestone alert + milestonesHit', hit);

  // --- scheduled tick, run in-process against the emulator
  const dec1 = Date.parse(`${cycleId}T00:00:00+07:00`);
  await db.doc('users/u2').set({ ...profile, notify: { ...profile.notify, enabled: false } });
  await waitFor(async () => (await db.doc('users/u2').get()).get('nextTickAt'), 'u2 scheduled');
  await db.doc('users/u2').update({ nextTickAt: ts(now - 60_000) });
  await db.doc('users/u2/recurring/r1').set({ name: 'Rent', amount: 300_000, categoryId: 'bills', rule: { freq: 'monthly', day: 1 }, nextDueAt: ts(dec1), active: true, createdAt: ts(now) });
  await db.doc('users/u2/goals/g2').set({ name: 'Trip', icon: 'plane', target: 2_000_000, saved: 0, startingAmount: 0, priority: 1, auto: { amount: 200_000 }, milestonesHit: [], createdAt: ts(now) });
  await fns.scheduledTick.run({ scheduleTime: new Date().toISOString() });
  const rec = await db.doc(`users/u2/transactions/rec_r1_${cycleId}`).get();
  assert(rec.exists, 'recurring auto-logged'); assert.equal(rec.get('source'), 'recurring'); assert.equal(rec.get('occurredAt').toMillis(), dec1);
  const nextDue = (await db.doc('users/u2/recurring/r1').get()).get('nextDueAt').toMillis();
  assert(nextDue > now, 'nextDueAt advanced'); console.log('ok tick → recurring logged, nextDueAt', new Date(nextDue).toISOString());
  const auto = await db.doc(`users/u2/goalContributions/auto_g2_${cycleId}`).get();
  assert(auto.exists); assert.equal(auto.get('amount'), 200_000); assert.equal(auto.get('at').toMillis(), dec1);
  assert.equal((await db.doc('users/u2/goals/g2').get()).get('saved'), 200_000);
  console.log('ok tick → auto-contribution booked at pay day');
  const nt = (await db.doc('users/u2').get()).get('nextTickAt').toMillis();
  assert(nt > Date.now()); console.log('ok tick → nextTickAt', new Date(nt).toISOString());
  // idempotent re-run
  await db.doc('users/u2').update({ nextTickAt: ts(Date.now() - 1000) });
  await fns.scheduledTick.run({ scheduleTime: new Date().toISOString() });
  assert.equal((await db.doc('users/u2/goals/g2').get()).get('saved'), 200_000, 'no double auto-contribution');
  assert.equal((await db.collection('users/u2/transactions').where('recurringId', '==', 'r1').get()).size, 1, 'no double recurring');
  console.log('ok tick re-run is idempotent');

  // --- account deletion: onUserDeleted is a v1 auth trigger; run it in-process
  await fns.onUserDeleted.run({ uid: 'u1' }, {});
  const left = await db.doc('users/u1').listCollections();
  const docExists = (await db.doc('users/u1').get()).exists;
  assert.equal(left.length + Number(docExists), 0);
  console.log('ok onUserDeleted → users/u1 tree removed');
  console.log('SMOKE PASSED');
  process.exit(0);
})().catch((e) => { console.error('SMOKE FAILED', e); process.exit(1); });
