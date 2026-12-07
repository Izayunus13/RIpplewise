// Firestore models → engine input. Pure; used by the client hook and by Cloud Functions.
import type { EngineInput } from '@/engine/types';
import type { Budget, Contribution, Goal, PartialProfile, Recurring, Transaction } from '../firebase/schema';

/** How far back to load transactions: current cycle (≤ 31 days) + 60 days of history for rate, σ and p95. */
export const HISTORY_DAYS = 100;

export interface UserData {
  profile: PartialProfile | null;
  transactions: Transaction[];
  recurring: Recurring[];
  budgets: Budget[];
  goals: Goal[];
  contributions: Contribution[];
  sentAlertKeys?: string[];
}

const usable = <T extends { planArchived?: boolean }>(xs: T[]) => xs.filter((x) => !x.planArchived); // §16.5 archived = paused

/** null until onboarding has filled income, pay day, timezone and currency. Plan-archived items are left out. */
export function toEngineInput(u: UserData): EngineInput | null {
  const p = u.profile;
  if (!p || p.income === undefined || !p.payDay || !p.timezone || !p.currency) return null;
  return {
    profile: { income: p.income, payDay: p.payDay, timezone: p.timezone, currency: p.currency },
    transactions: u.transactions.map((t) => ({
      id: t.id,
      kind: t.kind,
      amount: t.amount,
      categoryId: t.categoryId,
      occurredAt: t.occurredAt,
      oneTime: t.oneTime,
      source: t.source,
      recurringId: t.recurringId,
    })),
    recurring: usable(u.recurring).map((r) => ({ id: r.id, amount: r.amount, categoryId: r.categoryId, rule: r.rule, nextDueAt: r.nextDueAt, active: r.active })),
    budgets: usable(u.budgets).map((b) => ({ categoryId: b.categoryId, amount: b.amount })),
    goals: usable(u.goals).map((g) => ({
      id: g.id,
      target: g.target,
      saved: g.saved,
      deadline: g.deadline,
      priority: g.priority,
      auto: g.auto,
      createdAt: g.createdAt,
      milestonesHit: g.milestonesHit,
      completedAt: g.completedAt,
    })),
    contributions: u.contributions.map((c) => ({ goalId: c.goalId, amount: c.amount, at: c.at })),
    sentAlertKeys: u.sentAlertKeys,
  };
}
