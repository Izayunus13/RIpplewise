// Writes for the UI. Every input is validated with the same zod schemas the rules mirror.
// Writes apply to the local cache immediately (offline-first); `done` resolves when the server has the write.
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { getDb, getFirebaseAuth } from '../firebase/client';
import { toStore } from '../firebase/converters';
import {
  CATEGORY_KEYS,
  CategorySchema,
  GoalSchema,
  MILESTONES,
  normalize,
  PartialProfileSchema,
  RecurringRuleSchema,
  RecurringSchema,
  TIMESTAMP_FIELDS,
  TransactionSchema,
  type Category,
  type Goal,
  type PartialProfile,
  type RecurringRule,
} from '../firebase/schema';
import { nextDue } from './schedule';

const EXPORTED = ['transactions', 'categories', 'budgets', 'recurring', 'goals', 'goalContributions', 'alerts', 'aiMessages'] as const;

function uid(): string {
  const u = getFirebaseAuth().currentUser;
  if (!u) throw new Error('Not signed in');
  return u.uid;
}
const userDoc = (u = uid()) => doc(getDb(), 'users', u);
const col = (name: string, u = uid()) => collection(getDb(), 'users', u, name);

// ---------- transactions ----------
export interface TransactionDraft {
  kind?: 'expense' | 'income';
  amount: number; // minor units
  categoryId: string;
  note?: string;
  occurredAt?: number;
  oneTime?: boolean;
}
const TxInput = TransactionSchema.omit({ createdAt: true });

export function addTransaction(draft: TransactionDraft): { id: string; done: Promise<void> } {
  const data = TxInput.parse({
    kind: 'expense',
    oneTime: false,
    source: 'manual',
    occurredAt: Date.now(),
    ...draft,
    note: draft.note?.trim() || undefined,
  });
  const ref = doc(col('transactions'));
  return { id: ref.id, done: setDoc(ref, { ...toStore(data, TIMESTAMP_FIELDS.transactions), createdAt: serverTimestamp() }) };
}

export function updateTransaction(id: string, patch: Partial<TransactionDraft>): Promise<void> {
  const { note, ...rest } = TxInput.partial().parse(patch);
  const data: DocumentData = toStore(rest, TIMESTAMP_FIELDS.transactions);
  if ('note' in patch) data.note = note?.trim() ? note.trim() : deleteField();
  return updateDoc(doc(col('transactions'), id), data);
}

export const deleteTransaction = (id: string) => deleteDoc(doc(col('transactions'), id));

// ---------- profile & onboarding ----------
const ProfileInput = PartialProfileSchema.omit({ nextTickAt: true, updatedAt: true });

/** Merge-writes any subset of the profile (onboarding saves it step by step). */
export function saveProfile(partial: Omit<PartialProfile, 'nextTickAt' | 'updatedAt'>): Promise<void> {
  return setDoc(userDoc(), { ...ProfileInput.parse(partial), updatedAt: serverTimestamp() }, { merge: true });
}

export const completeOnboarding = () => saveProfile({ onboarding: { step: 'done', done: true } });

// ---------- categories & budgets ----------
const DEFAULT_ICONS: Record<(typeof CATEGORY_KEYS)[number], string> = {
  food: 'utensils',
  transport: 'bus',
  shopping: 'shopping-bag',
  bills: 'receipt',
  entertainment: 'clapperboard',
  health: 'heart-pulse',
  education: 'graduation-cap',
  personal: 'sparkles',
  social: 'gift',
  other: 'circle-ellipsis',
};
const CATEGORY_COLORS = ['#5EEAD4', '#A78BFA', '#7DD3FC', '#F9A8D4', '#FCD34D', '#86EFAC', '#FDBA74', '#C4B5FD'];

/** Built-in categories (ids = keys, labels localized by the UI). No-op when the user already has categories. */
export async function seedDefaultCategories(): Promise<void> {
  if (!(await getDocs(col('categories'))).empty) return;
  const batch = writeBatch(getDb());
  CATEGORY_KEYS.forEach((key, i) =>
    batch.set(doc(col('categories'), key), {
      key,
      icon: DEFAULT_ICONS[key],
      color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
      archived: false,
      order: i,
    }),
  );
  return batch.commit();
}

export function upsertCategory(c: Omit<Category, 'id'> & { id?: string }): { id: string; done: Promise<void> } {
  const { id, ...rest } = c;
  const ref = id ? doc(col('categories'), id) : doc(col('categories'));
  return { id: ref.id, done: setDoc(ref, toStore(CategorySchema.parse(rest), [])) };
}

export const archiveCategory = (id: string) => updateDoc(doc(col('categories'), id), { archived: true });

/** amount 0 removes the budget. */
export function setBudget(categoryId: string, amount: number): Promise<void> {
  const ref = doc(col('budgets'), categoryId);
  return amount === 0 ? deleteDoc(ref) : setDoc(ref, { amount: TransactionSchema.shape.amount.parse(amount) });
}

// ---------- recurring ----------
export interface RecurringDraft {
  id?: string;
  name: string;
  amount: number;
  categoryId: string;
  rule: RecurringRule;
  active?: boolean;
}

/** `timezone` = profile.timezone; nextDueAt is the next occurrence after now (today's due date is not back-logged). */
export function upsertRecurring(r: RecurringDraft, timezone: string): { id: string; done: Promise<void> } {
  const rule = RecurringRuleSchema.parse(r.rule);
  const data = RecurringSchema.omit({ createdAt: true }).parse({
    name: r.name.trim(),
    amount: r.amount,
    categoryId: r.categoryId,
    rule,
    active: r.active ?? true,
    nextDueAt: nextDue(rule, Date.now(), timezone),
  });
  const stored = toStore(data, TIMESTAMP_FIELDS.recurring);
  if (r.id) return { id: r.id, done: updateDoc(doc(col('recurring'), r.id), stored) };
  const ref = doc(col('recurring'));
  return { id: ref.id, done: setDoc(ref, { ...stored, createdAt: serverTimestamp() }) };
}

export const deleteRecurring = (id: string) => deleteDoc(doc(col('recurring'), id));

// ---------- goals ----------
export interface GoalDraft {
  id?: string;
  name: string;
  icon: string;
  target: number;
  startingAmount?: number; // create only
  deadline?: number;
  priority?: number;
  autoAmount?: number; // planned contribution per cycle
}

const crossed = (from: number, to: number, target: number) =>
  MILESTONES.filter((m) => from * 100 < m * target && to * 100 >= m * target);

export function upsertGoal(g: GoalDraft): { id: string; done: Promise<void> } {
  const editable = {
    name: g.name.trim(),
    icon: g.icon,
    target: g.target,
    deadline: g.deadline,
    priority: g.priority ?? 3,
    auto: g.autoAmount ? { amount: g.autoAmount } : undefined,
  };
  if (g.id) {
    const data = GoalSchema.pick({ name: true, icon: true, target: true, deadline: true, priority: true, auto: true }).parse(editable);
    return {
      id: g.id,
      done: updateDoc(doc(col('goals'), g.id), {
        ...toStore(data, TIMESTAMP_FIELDS.goals),
        ...(g.deadline === undefined ? { deadline: deleteField() } : {}),
        ...(g.autoAmount ? {} : { auto: deleteField() }),
      }),
    };
  }
  const start = g.startingAmount ?? 0;
  const data = GoalSchema.omit({ createdAt: true }).parse({
    ...editable,
    saved: start,
    startingAmount: start,
    milestonesHit: crossed(0, start, g.target), // already reached at creation: no celebration
    completedAt: start >= g.target ? Date.now() : undefined,
  });
  const ref = doc(col('goals'));
  return { id: ref.id, done: setDoc(ref, { ...toStore(data, TIMESTAMP_FIELDS.goals), createdAt: serverTimestamp() }) };
}

/** Deletes the goal and its contribution history. */
export async function deleteGoal(id: string): Promise<void> {
  const contribs = await getDocs(query(col('goalContributions'), where('goalId', '==', id)));
  const batch = writeBatch(getDb());
  contribs.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(col('goals'), id));
  return batch.commit();
}

/**
 * Contribution + goal.saved increment in one batch. Returns newly crossed milestones so the UI can celebrate at once;
 * milestonesHit is written by the onContributionWritten Function together with the milestone alert.
 */
export function addContribution(
  goal: Pick<Goal, 'id' | 'saved' | 'target'>,
  amount: number,
): { milestones: number[]; done: Promise<void> } {
  TransactionSchema.shape.amount.parse(amount);
  const after = goal.saved + amount;
  const milestones = crossed(goal.saved, after, goal.target);
  const batch = writeBatch(getDb());
  batch.set(doc(col('goalContributions')), { goalId: goal.id, amount, at: serverTimestamp(), source: 'manual' });
  batch.update(doc(col('goals'), goal.id), {
    saved: increment(amount),
    ...(after >= goal.target ? { completedAt: serverTimestamp() } : {}),
  });
  return { milestones, done: batch.commit() };
}

// ---------- alerts ----------
export const markAlertRead = (id: string) => updateDoc(doc(col('alerts'), id), { readAt: serverTimestamp() });

// ---------- account data ----------
/** Everything the user owns, timestamps as epoch ms (push tokens excluded: device identifiers, not user data). */
export async function exportAllData(): Promise<Record<string, unknown>> {
  const u = uid();
  const out: Record<string, unknown> = { exportedAt: new Date().toISOString(), profile: normalize((await getDoc(userDoc(u))).data() ?? null) };
  for (const name of EXPORTED) {
    out[name] = (await getDocs(col(name, u))).docs.map((d) => ({ id: d.id, ...(normalize(d.data()) as object) }));
  }
  return out;
}
