import { describe, expect, it } from 'vitest';
import { canAfford, computeSnapshot, getCycle, planSavingsGoal, splitBill, toMinor } from './index';
import type { EngineGoal, EngineInput, EngineProfile, EngineRecurring, EngineTransaction } from './types';

const TZ = 'Asia/Jakarta'; // UTC+7, no DST: local wall times below are exact
const at = (local: string) => Date.parse(`${local}+07:00`);
const DAY = 86_400_000;

let seq = 0;
const expense = (local: string, amount: number, extra: Partial<EngineTransaction> = {}): EngineTransaction => ({
  id: `t${seq++}`,
  kind: 'expense',
  amount,
  categoryId: 'food',
  occurredAt: at(local),
  source: 'manual',
  ...extra,
});
const dailyFrom = (firstNoon: string, days: number, amount: number) =>
  Array.from({ length: days }, (_, i): EngineTransaction => ({ ...expense(firstNoon, amount), occurredAt: at(firstNoon) + i * DAY }));

function input(over: Omit<Partial<EngineInput>, 'profile'> & { profile?: Partial<EngineProfile> } = {}): EngineInput {
  return {
    profile: { income: 3_000_000, payDay: 1, timezone: TZ, currency: 'IDR', ...over.profile },
    transactions: over.transactions ?? [],
    recurring: over.recurring ?? [],
    budgets: over.budgets ?? [],
    goals: over.goals ?? [],
    contributions: over.contributions ?? [],
  };
}
const goal = (g: Partial<EngineGoal> & Pick<EngineGoal, 'id' | 'target' | 'saved'>): EngineGoal => ({
  priority: 1,
  createdAt: at('2026-11-01T00:00:00'),
  milestonesHit: [],
  ...g,
});

const NOW = at('2026-12-07T12:00:00'); // cycle 2026-12-01 → 2027-01-01, 25 whole days left incl. today

describe('money', () => {
  it('converts major → minor per currency (IDR 0, USD 2, JPY 0, KWD 3), half away from zero', () => {
    expect(toMinor('50000', 'IDR')).toBe(50000);
    expect(toMinor('12.5', 'IDR')).toBe(13);
    expect(toMinor(12.5, 'USD')).toBe(1250);
    expect(toMinor('0.005', 'USD')).toBe(1);
    expect(toMinor('-0.005', 'USD')).toBe(-1);
    expect(toMinor('1500', 'JPY')).toBe(1500);
    expect(toMinor('1.2345', 'KWD')).toBe(1235);
    expect(() => toMinor('1e3', 'USD')).toThrow(RangeError);
  });

  it('splits bills into shares that differ by ≤ 1 minor unit and sum exactly', () => {
    expect(splitBill(240000, 3)).toEqual([80000, 80000, 80000]);
    const shares = splitBill(100, 3);
    expect(shares).toEqual([34, 33, 33]);
    expect(shares.reduce((a, b) => a + b)).toBe(100);
  });
});

describe('cycle', () => {
  const cycle = (payDay: number, local: string) => getCycle({ income: 0, payDay, timezone: TZ, currency: 'IDR' }, at(local));

  it('clamps pay day 29–31 to short months', () => {
    expect(cycle(31, '2027-02-15T10:00:00')).toMatchObject({ id: '2027-01-31', end: at('2027-02-28T00:00:00') });
    expect(cycle(31, '2027-02-28T10:00:00')).toMatchObject({ id: '2027-02-28', end: at('2027-03-31T00:00:00') });
    expect(cycle(29, '2027-02-28T08:00:00').id).toBe('2027-02-28');
    expect(cycle(30, '2028-03-10T00:00:00')).toMatchObject({ id: '2028-02-29', end: at('2028-03-30T00:00:00') }); // leap year
  });

  it('switches cycle at local midnight, not UTC (23:59 vs 00:01)', () => {
    const tx = [expense('2026-12-24T23:59:00', 50000)];
    const before = computeSnapshot(input({ profile: { payDay: 25 }, transactions: tx }), at('2026-12-24T23:59:30'));
    const after = computeSnapshot(input({ profile: { payDay: 25 }, transactions: tx }), at('2026-12-25T00:01:00'));
    expect(before.cycle.id).toBe('2026-11-25');
    expect(before).toMatchObject({ spent: 50000, spentToday: 50000 });
    expect(after.cycle.id).toBe('2026-12-25');
    expect(after).toMatchObject({ spent: 0, spentToday: 0 });
  });
});

describe('snapshot', () => {
  it('no data: no prediction, safe-to-spend = income over whole days left', () => {
    const s = computeSnapshot(input(), NOW);
    expect(s.runOut).toEqual({ status: 'insufficient-data', daysOfData: 0 });
    expect(s.safeToday).toBe(120000); // 3,000,000 / 25
    expect(s.triggers).toEqual([]);
    expect(s.mood).toBe('calm');
  });

  it('safe-to-spend is stable within the day; spending reduces only what remains', () => {
    const morning = computeSnapshot(input(), at('2026-12-07T09:00:00'));
    const evening = computeSnapshot(input({ transactions: [expense('2026-12-07T10:00:00', 30000)] }), at('2026-12-07T21:00:00'));
    expect(morning.safeToday).toBe(120000);
    expect(evening).toMatchObject({ safeToday: 120000, safeRemainingToday: 90000, balance: 2_970_000 });
  });

  it('zero income: any spending is over income (urgent, exact amount) and runs out today', () => {
    const s = computeSnapshot(input({ profile: { income: 0 }, transactions: [expense('2026-12-07T10:00:00', 10000)] }), NOW);
    expect(s.triggers.find((t) => t.kind === 'over-income')).toMatchObject({ level: 'urgent', vars: { over: 10000 } });
    expect(s.runOut).toMatchObject({ status: 'runs-out', date: at('2026-12-07T00:00:00'), daysLeft: 0 });
    expect(s.triggers.find((t) => t.kind === 'pace')?.level).toBe('urgent');
    expect(s).toMatchObject({ safeToday: 0, mood: 'alarmed' });
  });

  it('a single huge purchase is excluded from the rate but still leaves the balance', () => {
    const tx = [...dailyFrom('2026-12-06T12:00:00', 14, 20000), expense('2026-12-15T15:00:00', 2_000_000)];
    const s = computeSnapshot(input({ transactions: tx }), at('2026-12-20T12:00:00'));
    expect(s.rate.blended).toBeCloseTo(20000, 6);
    expect(s.rate.sigma).toBe(0);
    expect(s.spent).toBe(2_280_000);
    expect(s.balance).toBe(720_000);
  });

  it('recurring due on the run-out day is what tips the balance', () => {
    const rent: EngineRecurring = {
      id: 'rent',
      amount: 800_000,
      categoryId: 'bills',
      rule: { freq: 'monthly', day: 20 },
      nextDueAt: at('2026-12-20T00:00:00'),
      active: true,
    };
    const s = computeSnapshot(input({ profile: { income: 1_000_000 }, transactions: dailyFrom('2026-12-01T12:00:00', 6, 20000), recurring: [rent] }), NOW);
    expect(s.recurringFuture).toBe(800_000);
    expect(s.runOut).toMatchObject({ status: 'runs-out', date: at('2026-12-20T00:00:00'), daysLeft: 13 });
    expect(s.triggers.find((t) => t.kind === 'pace')?.level).toBe('caution');
    expect(s.safeToday).toBe(3200); // (880,000 − 800,000) / 25
  });

  it('reminds the day before each weekly occurrence, keyed by due day', () => {
    const tuesday = new Date(Date.UTC(2026, 11, 8)).getUTCDay();
    const sub: EngineRecurring = {
      id: 'sub',
      amount: 50000,
      categoryId: 'bills',
      rule: { freq: 'weekly', weekday: tuesday },
      nextDueAt: at('2026-12-08T00:00:00'),
      active: true,
    };
    const s = computeSnapshot(input({ recurring: [sub] }), NOW);
    expect(s.recurringFuture).toBe(4 * 50000); // Dec 8, 15, 22, 29
    expect(s.triggers).toContainEqual({
      key: '2026-12-01:recurring-due:reminder:sub:2026-12-08',
      kind: 'recurring-due',
      level: 'reminder',
      subjectId: 'sub',
      vars: { amount: 50000, dueAt: at('2026-12-08T00:00:00') },
    });
  });

  it('category levels are exact at 50 / 80 / 100 %', () => {
    const level = (spent: number) =>
      computeSnapshot(input({ budgets: [{ categoryId: 'food', amount: 100000 }], transactions: [expense('2026-12-02T12:00:00', spent)] }), NOW).categories[0].level;
    expect([49999, 50000, 79999, 80000, 99999, 100000].map(level)).toEqual([undefined, 'info', 'info', 'caution', 'caution', 'alert']);
  });

  it('income 80 % is a caution', () => {
    const s = computeSnapshot(input({ transactions: [expense('2026-12-02T12:00:00', 2_400_000)] }), NOW);
    expect(s.triggers.find((t) => t.kind === 'income-80')).toMatchObject({ level: 'caution', vars: { percent: 80 } });
  });

  it('contributions leave the balance; planned auto-contributions are reserved', () => {
    const g = goal({ id: 'g', target: 1_000_000, saved: 100_000, auto: { amount: 250_000 } });
    const s = computeSnapshot(input({ goals: [g], contributions: [{ goalId: 'g', amount: 100_000, at: at('2026-12-02T09:00:00') }] }), NOW);
    expect(s).toMatchObject({ saved: 100_000, balance: 2_900_000, goalsFuture: 150_000 });
    expect(s.safeToday).toBe(110_000); // (2,900,000 − 150,000) / 25
  });
});

describe('goals', () => {
  it('a goal past its deadline is not realistic and at risk', () => {
    const g = goal({ id: 'late', target: 1_000_000, saved: 100_000, deadline: at('2026-11-30T00:00:00') });
    const s = computeSnapshot(input({ goals: [g] }), NOW);
    expect(s.goals[0]).toMatchObject({ feasibility: 'not-realistic', remaining: 900_000 });
    expect(s.triggers.find((t) => t.kind === 'goal-at-risk')?.subjectId).toBe('late');
  });

  it('a completed goal is done and raises nothing', () => {
    const g = goal({ id: 'done', target: 500_000, saved: 500_000, completedAt: at('2026-12-01T09:00:00'), milestonesHit: [25, 50, 75, 100] });
    const s = computeSnapshot(input({ goals: [g] }), NOW);
    expect(s.goals[0]).toMatchObject({ feasibility: 'done', remaining: 0 });
    expect(s.triggers).toEqual([]);
  });

  it('a newly crossed milestone fires once, keyed by milestone, and Plip celebrates', () => {
    const g = goal({ id: 'trip', target: 1_000_000, saved: 500_000, milestonesHit: [25] });
    const s = computeSnapshot(input({ goals: [g] }), NOW);
    expect(s.triggers).toContainEqual(expect.objectContaining({ key: '2026-12-01:milestone:info:trip:50', vars: { milestone: 50 } }));
    expect(s.mood).toBe('celebrating');
  });

  it('plans a new goal: required per day is the ceiling over whole days to the deadline', () => {
    const p = planSavingsGoal({ target: 3_000_000, saved: 0, deadline: NOW + 30 * DAY }, input(), NOW);
    expect(p).toMatchObject({ perDay: 100_000, remaining: 3_000_000 });
    expect(planSavingsGoal({ target: 1000, saved: 0, deadline: NOW + 3 * DAY }, input(), NOW).perDay).toBe(334);
  });
});

describe('canAfford', () => {
  it('compares with what is left of today and reports the shortfall', () => {
    expect(canAfford(input(), 50000, NOW)).toMatchObject({ ok: true, safeRemainingAfter: 70000, shortfall: 0 });
    expect(canAfford(input(), 200000, NOW)).toMatchObject({ ok: false, safeRemainingAfter: 0, shortfall: 80000 });
    expect(() => canAfford(input(), 0, NOW)).toThrow(RangeError);
  });
});
