// Admin-side loader shared by Cloud Functions and the Next AI route. Deliberately NOT 'server-only'
// (that package throws in plain Node, i.e. inside Functions); only type imports from firebase-admin.
import type { Firestore, QuerySnapshot } from 'firebase-admin/firestore';
import type { EngineInput } from '@/engine/types';
import { toEngineInput, HISTORY_DAYS } from '../data/engine-input';
import {
  BudgetSchema,
  CategorySchema,
  ContributionSchema,
  GoalSchema,
  parseDoc,
  PartialProfileSchema,
  RecurringSchema,
  TransactionSchema,
  type PartialProfile,
} from './schema';
import type { z } from 'zod';

const DAY = 86_400_000;

type Snap = QuerySnapshot;
// One malformed doc must not take the whole user down: skip it and log.
function docs<T extends object>(snap: Snap, schema: z.ZodType<T>): Array<T & { id: string }> {
  return snap.docs.flatMap((d) => {
    try {
      return [{ ...parseDoc(schema, d.data(), d.ref.path), id: d.id }];
    } catch (e) {
      console.warn(String(e));
      return [];
    }
  });
}

export interface AdminUserData {
  input: EngineInput;
  profile: PartialProfile & { locale: string; currency: string; timezone: string };
  categories: Array<{ id: string; key?: string; name?: string }>;
  goals: Array<{ id: string; icon: string }>;
}

/** Everything the engine needs for one user. null when the user has no complete profile yet (onboarding unfinished). */
export async function loadEngineInputAdmin(db: Firestore, uid: string, now: number): Promise<AdminUserData | null> {
  const user = db.collection('users').doc(uid);
  const [p, tx, rec, bud, goals, contrib, cats, alerts] = await Promise.all([
    user.get(),
    user.collection('transactions').where('occurredAt', '>=', new Date(now - HISTORY_DAYS * DAY)).get(),
    user.collection('recurring').get(),
    user.collection('budgets').get(),
    user.collection('goals').get(),
    user.collection('goalContributions').get(),
    user.collection('categories').get(),
    user.collection('alerts').where('createdAt', '>=', new Date(now - 45 * DAY)).select().get(),
  ]);
  if (!p.exists) return null;
  const profile = parseDoc(PartialProfileSchema, p.data(), p.ref.path);
  const goalDocs = docs(goals, GoalSchema);
  const input = toEngineInput({
    profile,
    transactions: docs(tx, TransactionSchema),
    recurring: docs(rec, RecurringSchema),
    budgets: docs(bud, BudgetSchema).map(({ id, amount, planArchived }) => ({ categoryId: id, amount, ...(planArchived && { planArchived }) })),
    goals: goalDocs,
    contributions: docs(contrib, ContributionSchema),
    sentAlertKeys: alerts.docs.map((d) => d.id),
  });
  if (!input || !profile.locale) return null;
  return {
    input,
    profile: { ...profile, locale: profile.locale, currency: input.profile.currency, timezone: input.profile.timezone },
    categories: docs(cats, CategorySchema).map(({ id, key, name }) => ({ id, key, name })),
    goals: goalDocs.map(({ id, icon }) => ({ id, icon })),
  };
}
