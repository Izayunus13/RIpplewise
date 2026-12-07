'use client';
// Live Firestore hooks for the UI. Every hook returns { data, loading, error }; data is undefined while loading or signed out.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  where,
  type DocumentReference,
  type FirestoreDataConverter,
  type Query,
  type QueryConstraint,
} from 'firebase/firestore';
import { computeSnapshot } from '@/engine';
import type { EngineInput, Snapshot } from '@/engine/types';
import { firebaseConfigured, getDb, getFirebaseAuth } from '../firebase/client';
import { converter } from '../firebase/converters';
import {
  AiMessageSchema,
  AlertSchema,
  BudgetSchema,
  CategorySchema,
  ContributionSchema,
  GoalSchema,
  PartialProfileSchema,
  RecurringSchema,
  TransactionSchema,
  type AiMessage,
  type Alert,
  type Budget,
  type Category,
  type Contribution,
  type Goal,
  type PartialProfile,
  type Recurring,
  type Transaction,
} from '../firebase/schema';
import { HISTORY_DAYS, toEngineInput } from './engine-input';

export interface Result<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
}

const DAY = 86_400_000;

// ---------- auth (one listener shared by every component) ----------
let authState: { user: User | null; ready: boolean; error: Error | null } = { user: null, ready: false, error: null };
const authListeners = new Set<() => void>();
let authStarted = false;

function subscribeAuth(cb: () => void) {
  authListeners.add(cb);
  if (!authStarted && firebaseConfigured) {
    authStarted = true;
    const emit = (next: typeof authState) => {
      authState = next;
      authListeners.forEach((l) => l());
    };
    onAuthStateChanged(
      getFirebaseAuth(),
      (user) => emit({ user, ready: true, error: null }),
      (error) => emit({ user: null, ready: true, error }),
    );
  }
  return () => authListeners.delete(cb);
}
const SERVER_AUTH = { user: null, ready: false, error: null };

export function useAuthUser(): Result<User | null> {
  const s = useSyncExternalStore(subscribeAuth, () => authState, () => SERVER_AUTH);
  if (!firebaseConfigured) return { data: null, loading: false, error: null };
  return { data: s.ready ? s.user : undefined, loading: !s.ready, error: s.error };
}

// ---------- generic live subscription keyed by a string (resubscribes when the key changes) ----------
function useLive<T>(key: string | null, open: (next: (v: T) => void, fail: (e: Error) => void) => () => void): Result<T> {
  const [state, setState] = useState<{ key: string | null; data?: T; error: Error | null }>({ key: null, error: null });
  useEffect(() => {
    if (key === null) return;
    return open(
      (data) => setState({ key, data, error: null }),
      (error) => setState({ key, error }),
    );
    // `open` is rebuilt every render; `key` encodes everything it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const fresh = key !== null && state.key === key;
  // Stable identity so downstream useMemo (engine input, snapshot) only recomputes on real data changes.
  return useMemo(
    () => ({ data: fresh ? state.data : undefined, loading: key !== null && !fresh, error: fresh ? state.error : null }),
    [fresh, key, state],
  );
}

function useUid(): string | null {
  return useAuthUser().data?.uid ?? null;
}

// Malformed docs are skipped (and logged) instead of failing the whole list.
function liveQuery<T>(q: Query<T>) {
  return (next: (v: T[]) => void, fail: (e: Error) => void) =>
    onSnapshot(
      q,
      (snap) =>
        next(
          snap.docs.flatMap((d) => {
            try {
              return [d.data()];
            } catch (e) {
              console.warn(e);
              return [];
            }
          }),
        ),
      fail,
    );
}
function liveDoc<T>(ref: DocumentReference<T>) {
  return (next: (v: T | null) => void, fail: (e: Error) => void) =>
    onSnapshot(
      ref,
      (snap) => {
        try {
          next(snap.exists() ? snap.data() : null);
        } catch (e) {
          fail(e as Error);
        }
      },
      fail,
    );
}

const conv = {
  profile: converter(PartialProfileSchema, ['nextTickAt', 'updatedAt']),
  transactions: converter(TransactionSchema),
  categories: converter(CategorySchema),
  budgets: converter(BudgetSchema),
  recurring: converter(RecurringSchema),
  goals: converter(GoalSchema),
  goalContributions: converter(ContributionSchema),
  alerts: converter(AlertSchema),
  aiMessages: converter(AiMessageSchema),
};
function sub<T>(uid: string, name: string, c: FirestoreDataConverter<T>, ...q: QueryConstraint[]): Query<T> {
  return query(collection(getDb(), 'users', uid, name).withConverter(c), ...q);
}

// ---------- public hooks ----------
export function useProfile(): Result<PartialProfile | null> {
  const uid = useUid();
  return useLive(uid && `profile:${uid}`, (n, f) => liveDoc(doc(getDb(), 'users', uid!).withConverter(conv.profile))(n, f));
}

export function useCategories(): Result<Category[]> {
  const uid = useUid();
  return useLive(uid && `categories:${uid}`, (n, f) => liveQuery(sub(uid!, 'categories', conv.categories, orderBy('order')))(n, f));
}

export function useBudgets(): Result<Budget[]> {
  const uid = useUid();
  const r = useLive<Array<{ id: string; amount: number; planArchived?: boolean }>>(uid && `budgets:${uid}`, (n, f) => liveQuery(sub(uid!, 'budgets', conv.budgets))(n, f));
  return useMemo(() => ({ ...r, data: r.data?.map(({ id, amount, planArchived }) => ({ categoryId: id, amount, ...(planArchived && { planArchived }) })) }), [r]);
}

export function useRecurring(): Result<Recurring[]> {
  const uid = useUid();
  return useLive(uid && `recurring:${uid}`, (n, f) => liveQuery(sub(uid!, 'recurring', conv.recurring, orderBy('nextDueAt')))(n, f));
}

export function useGoals(): Result<Goal[]> {
  const uid = useUid();
  const r = useLive<Goal[]>(uid && `goals:${uid}`, (n, f) => liveQuery(sub(uid!, 'goals', conv.goals, orderBy('createdAt')))(n, f));
  return useMemo(() => ({ ...r, data: r.data && [...r.data].sort((a, b) => a.priority - b.priority) }), [r]);
}

export function useGoal(id: string): Result<Goal | null> {
  const uid = useUid();
  return useLive(uid && `goal:${uid}:${id}`, (n, f) =>
    liveDoc(doc(getDb(), 'users', uid!, 'goals', id).withConverter(conv.goals))(n, f),
  );
}

/** All contributions, or one goal's history (newest first). */
export function useContributions(goalId?: string): Result<Contribution[]> {
  const uid = useUid();
  return useLive(uid && `contrib:${uid}:${goalId ?? '*'}`, (n, f) =>
    liveQuery(sub(uid!, 'goalContributions', conv.goalContributions, ...(goalId ? [where('goalId', '==', goalId)] : []), orderBy('at', 'desc')))(n, f),
  );
}

export function useAlerts(): Result<Alert[]> {
  const uid = useUid();
  return useLive(uid && `alerts:${uid}`, (n, f) => liveQuery(sub(uid!, 'alerts', conv.alerts, orderBy('createdAt', 'desc'), limit(100)))(n, f));
}

/** Chat history, oldest first (last 50). */
export function useAiMessages(): Result<AiMessage[]> {
  const uid = useUid();
  const r = useLive<AiMessage[]>(uid && `ai:${uid}`, (n, f) => liveQuery(sub(uid!, 'aiMessages', conv.aiMessages, orderBy('createdAt', 'desc'), limit(50)))(n, f));
  return useMemo(() => ({ ...r, data: r.data && [...r.data].reverse() }), [r]);
}

export interface TransactionFilter {
  from?: number;
  to?: number; // exclusive
  categoryId?: string;
  search?: string; // case-insensitive match on the note
}

/** Newest first, up to 500 rows. */
export function useTransactions(f: TransactionFilter = {}): Result<Transaction[]> {
  const uid = useUid();
  const c: QueryConstraint[] = [];
  if (f.categoryId) c.push(where('categoryId', '==', f.categoryId));
  if (f.from !== undefined) c.push(where('occurredAt', '>=', Timestamp.fromMillis(f.from)));
  if (f.to !== undefined) c.push(where('occurredAt', '<', Timestamp.fromMillis(f.to)));
  const r = useLive<Transaction[]>(uid && `tx:${uid}:${f.categoryId ?? ''}:${f.from ?? ''}:${f.to ?? ''}`, (n, fail) =>
    liveQuery(sub(uid!, 'transactions', conv.transactions, ...c, orderBy('occurredAt', 'desc'), limit(500)))(n, fail),
  );
  const s = f.search?.trim().toLocaleLowerCase();
  // shortcut: search is client-side over the loaded 500 rows; add a search index if users need full-history search.
  return useMemo(() => ({ ...r, data: s ? r.data?.filter((t) => t.note?.toLocaleLowerCase().includes(s)) : r.data }), [r, s]);
}

/** Re-renders every `ms` with the current time (for the live clock and snapshot recompute). */
export function useNow(ms = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Engine input for the signed-in user; data is null until onboarding has completed the money profile. */
export function useEngineInput(): Result<EngineInput | null> {
  const now = useNow();
  const since = (Math.floor(now / DAY) - HISTORY_DAYS) * DAY; // changes once a day → one resubscribe per day
  const profile = useProfile();
  const tx = useTransactions({ from: since });
  const recurring = useRecurring();
  const budgets = useBudgets();
  const goals = useGoals();
  const contributions = useContributions();
  const parts = [profile, tx, recurring, budgets, goals, contributions];
  const error = parts.find((p) => p.error)?.error ?? null;
  const loading = parts.some((p) => p.loading);
  const data = useMemo(
    () =>
      loading || profile.data === undefined
        ? undefined
        : toEngineInput({
            profile: profile.data,
            transactions: tx.data ?? [],
            recurring: recurring.data ?? [],
            budgets: budgets.data ?? [],
            goals: goals.data ?? [],
            contributions: contributions.data ?? [],
          }),
    [loading, profile.data, tx.data, recurring.data, budgets.data, goals.data, contributions.data],
  );
  return useMemo(() => ({ data, loading, error }), [data, loading, error]);
}

/** The engine snapshot, recomputed on every data change and every minute. data is null before onboarding is complete. */
export function useSnapshot(): Result<Snapshot | null> {
  const input = useEngineInput();
  const now = useNow();
  return useMemo(() => {
    if (!input.data) return { data: input.data, loading: input.loading, error: input.error };
    try {
      return { data: computeSnapshot(input.data, now), loading: false, error: null };
    } catch (e) {
      return { data: undefined, loading: false, error: e as Error };
    }
  }, [input, now]);
}
