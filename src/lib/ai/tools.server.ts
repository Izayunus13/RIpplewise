// Ripplewise AI tools: thin adapters over the engine. The model never computes; every number it may say
// comes back here as { minor, formatted } (money) or { date, formatted } (days), already localized.
import { canAfford, planSavingsGoal, splitBill, toMinor } from '@/engine';
import type { Instant, Money, RunOut, Snapshot } from '@/engine/types';
import type { AdminUserData } from '@/lib/firebase/admin';
import { formatDate, formatMoney } from '@/lib/format';
import { webSearch, type ToolSpec } from './provider';

export interface ToolCtx {
  data: AdminUserData;
  snapshot: Snapshot;
  now: Instant;
  locale: string;
}

const DAY = 86_400_000;
const obj = (properties: Record<string, unknown>): ToolSpec['input_schema'] => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

export const TOOLS: ToolSpec[] = [
  { name: 'getBalance', description: "This cycle's income, total spent, remaining balance and the next pay day.", input_schema: obj({}) },
  {
    name: 'getSafeToSpend',
    description: 'How much the user can spend today and still last until pay day, after bills and savings already reserved.',
    input_schema: obj({}),
  },
  { name: 'projectRunOut', description: 'When the money is predicted to run out at the current pace (with a likely range), or whether it lasts until pay day.', input_schema: obj({}) },
  {
    name: 'canAfford',
    description: 'Whether a purchase of the given amount fits today, and its effect on the run-out date.',
    input_schema: obj({ amount: { type: 'number', description: 'Amount in major currency units exactly as the user said it (e.g. 50000 for Rp50.000, 12.5 for $12.50).' } }),
  },
  {
    name: 'getCategoryStatus',
    description: 'Spending vs budget per category this cycle. Pass a category key/name, or an empty string for all.',
    input_schema: obj({ category: { type: 'string' } }),
  },
  {
    name: 'planSavingsGoal',
    description: 'Plan for a NEW savings target: required saving per day/week/month and whether it is realistic.',
    input_schema: obj({
      target: { type: 'number', description: 'Major units.' },
      alreadySaved: { type: 'number', description: 'Major units; 0 if none.' },
      deadline: { type: 'string', description: 'YYYY-MM-DD, or empty string for no deadline.' },
    }),
  },
  { name: 'getGoalStatus', description: "Progress and plan of the user's existing savings goals. Goals appear as [[goal:id]] tokens.", input_schema: obj({}) },
  {
    name: 'splitBill',
    description: 'Split a bill into equal shares that add up exactly.',
    input_schema: obj({ total: { type: 'number', description: 'Major units.' }, people: { type: 'integer', minimum: 2, maximum: 50 } }),
  },
  {
    name: 'getSpendingSummary',
    description: 'Spending over the last 7 or 30 days compared with the period before, with top categories.',
    input_schema: obj({ period: { type: 'string', enum: ['week', 'month'] } }),
  },
  {
    name: 'searchWeb',
    description:
      'Google Search for anything outside this budget: prices, news, products, places, how-tos, general knowledge. Write a short search query in the most useful language; never include the user’s own amounts or personal details.',
    input_schema: obj({ query: { type: 'string' } }),
  },
];

export function makeRunTool(ctx: ToolCtx) {
  const { data, snapshot: s, now, locale } = ctx;
  const { currency, timezone } = data.profile;
  const money = (minor: Money) => ({ minor, formatted: formatMoney(minor, currency, locale) });
  const isoDay = new Intl.DateTimeFormat('en-CA', { timeZone: timezone }); // local YYYY-MM-DD
  const day = (t: Instant) => ({ date: isoDay.format(t), formatted: formatDate(t, locale, timezone) });
  const label = (categoryId: string) => {
    const c = data.categories.find((x) => x.id === categoryId);
    return c?.name ?? c?.key ?? categoryId;
  };
  const runOut = (r: RunOut) =>
    r.status === 'runs-out'
      ? { status: r.status, date: day(r.date), likelyFrom: day(r.earliest), likelyTo: day(r.latest), daysLeft: r.daysLeft, payday: day(s.cycle.end) }
      : r.status === 'lasts'
        ? { status: r.status, payday: day(s.cycle.end) }
        : { status: r.status, daysOfData: r.daysOfData, note: 'Fewer than 3 days of spending logged; no prediction yet.' };

  const handlers: Record<string, (input: Record<string, unknown>) => unknown> = {
    getBalance: () => ({
      income: money(s.income),
      spent: money(s.spent),
      balance: money(s.balance),
      overIncome: s.balance < 0 ? money(-s.balance) : null,
      payday: day(s.cycle.end),
      daysToPayday: Math.round(s.cycle.remainingDays * 10) / 10,
    }),
    getSafeToSpend: () => ({
      safeToday: money(s.safeToday),
      spentToday: money(s.spentToday),
      safeRemainingToday: money(s.safeRemainingToday),
      reservedForBills: money(s.recurringFuture),
      reservedForGoals: money(s.goalsFuture),
      payday: day(s.cycle.end),
    }),
    projectRunOut: () => runOut(s.runOut),
    canAfford: ({ amount }) => {
      const r = canAfford(data.input, toMinor(Number(amount), currency), now);
      return { ok: r.ok, amount: money(r.amount), safeRemainingAfter: money(r.safeRemainingAfter), shortfall: money(r.shortfall), runOutAfter: runOut(r.runOutAfter) };
    },
    getCategoryStatus: ({ category }) => {
      const q = String(category ?? '').trim().toLowerCase();
      return s.categories
        .filter((c) => !q || label(c.categoryId).toLowerCase().includes(q) || c.categoryId === q)
        .map((c) => ({
          category: label(c.categoryId),
          spent: money(c.spent),
          budget: c.budget === undefined ? null : money(c.budget),
          percentOfBudget: c.ratio === undefined ? null : Math.round(c.ratio * 100),
          level: c.level ?? 'ok',
        }));
    },
    planSavingsGoal: ({ target, alreadySaved, deadline }) => {
      // shortcut: deadline = UTC noon of that date (same calendar day for zones within ±12h); use TZDate if UTC+13/14 users appear.
      const d = typeof deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(deadline) ? Date.parse(`${deadline}T12:00:00Z`) : undefined;
      if (d !== undefined && d <= now) throw new Error('deadline must be in the future');
      const p = planSavingsGoal({ target: toMinor(Number(target), currency), saved: toMinor(Number(alreadySaved) || 0, currency), deadline: d }, data.input, now);
      return {
        remaining: money(p.remaining),
        perDay: money(p.perDay),
        perWeek: money(p.perWeek),
        perMonth: money(p.perMonth),
        feasibility: p.feasibility,
        projectedDate: p.projectedDate ? day(p.projectedDate) : null,
        suggestion: p.suggestion ? { deadline: p.suggestion.deadline ? day(p.suggestion.deadline) : null, perDay: p.suggestion.perDay ? money(p.suggestion.perDay) : null } : null,
      };
    },
    getGoalStatus: () =>
      s.goals.map((g) => ({
        goal: `[[goal:${g.goalId}]]`,
        icon: data.goals.find((x) => x.id === g.goalId)?.icon ?? null,
        progressPercent: Math.round(g.progress * 100),
        remaining: money(g.remaining),
        perDay: money(g.perDay),
        feasibility: g.feasibility,
        projectedDate: g.projectedDate ? day(g.projectedDate) : null,
        nextMilestone: g.nextMilestone ?? null,
      })),
    splitBill: ({ total, people }) => {
      const shares = splitBill(toMinor(Number(total), currency), Number(people));
      return { total: money(shares.reduce((a, b) => a + b, 0)), shares: shares.map(money) };
    },
    getSpendingSummary: ({ period }) => {
      const days = period === 'month' ? 30 : 7;
      const sum = (from: number, to: number) => {
        const byCat = new Map<string, number>();
        let total = 0;
        for (const t of data.input.transactions) {
          if (t.kind !== 'expense' || t.occurredAt < from || t.occurredAt >= to) continue;
          total += t.amount;
          byCat.set(t.categoryId, (byCat.get(t.categoryId) ?? 0) + t.amount);
        }
        return { total, byCat };
      };
      const cur = sum(now - days * DAY, now);
      const prev = sum(now - 2 * days * DAY, now - days * DAY);
      const top = [...cur.byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
      return {
        period,
        spent: money(cur.total),
        previousPeriodSpent: money(prev.total),
        changePercent: prev.total ? Math.round(((cur.total - prev.total) / prev.total) * 100) : null,
        topCategories: top.map(([id, v]) => ({ category: label(id), spent: money(v) })),
      };
    },
    searchWeb: async ({ query }) => (await webSearch(String(query ?? '').slice(0, 300))) ?? { error: 'Web search is not set up on this server.' },
  };

  return async (name: string, input: unknown) => {
    const h = handlers[name];
    if (!h) throw new Error(`unknown tool ${name}`);
    return h((input ?? {}) as Record<string, unknown>);
  };
}
