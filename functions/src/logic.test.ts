import { describe, expect, it } from 'vitest';
import { getCycle } from '../../src/engine';
import type { EngineInput } from '../../src/engine/types';
import { autoContributionsDue, dailyReminderDue, dueOccurrences, freshTriggers, milestonesUpTo, needsReschedule, pushAllowed } from './logic';

const tz = 'Asia/Jakarta'; // UTC+7
const at = (iso: string) => Date.parse(iso);
const notify = { enabled: true, dailyTime: '20:00', quietStart: '22:00', quietEnd: '07:00' };
const input = (over: Partial<EngineInput> = {}): EngineInput => ({
  profile: { income: 5_000_000, payDay: 25, timezone: tz, currency: 'IDR' },
  transactions: [],
  recurring: [],
  budgets: [],
  goals: [],
  contributions: [],
  ...over,
});

describe('functions logic', () => {
  it('freshTriggers drops already-sent keys', () => {
    const t = (key: string) => ({ key, kind: 'pace' as const, level: 'caution' as const, vars: {} });
    expect(freshTriggers([t('a'), t('b')], ['a']).map((x) => x.key)).toEqual(['b']);
    expect(milestonesUpTo(50)).toEqual([25, 50]);
  });

  it('pushes respect the toggle and quiet hours', () => {
    expect(pushAllowed(notify, tz, at('2026-12-07T13:00:00Z'))).toBe(true); // 20:00
    expect(pushAllowed(notify, tz, at('2026-12-07T17:05:00Z'))).toBe(false); // 00:05 quiet
    expect(pushAllowed({ ...notify, enabled: false }, tz, at('2026-12-07T13:00:00Z'))).toBe(false);
  });

  it('daily reminder: after the reminder time, outside quiet hours, only if nothing was logged today', () => {
    const eight = at('2026-12-07T13:00:00Z'); // 20:00 local
    expect(dailyReminderDue(notify, tz, at('2026-12-07T12:00:00Z'), input())).toBe(false); // 19:00
    expect(dailyReminderDue(notify, tz, eight, input())).toBe(true);
    const logged = { id: 't', kind: 'expense' as const, amount: 1, categoryId: 'food', occurredAt: at('2026-12-07T01:00:00Z'), source: 'manual' as const };
    expect(dailyReminderDue(notify, tz, eight, input({ transactions: [logged] }))).toBe(false);
    expect(dailyReminderDue(notify, tz, eight, input({ transactions: [{ ...logged, source: 'recurring' }] }))).toBe(true);
    expect(dailyReminderDue({ ...notify, dailyTime: '23:00' }, tz, at('2026-12-07T16:30:00Z'), input())).toBe(false); // 23:30 quiet
  });

  it('dueOccurrences catches up overdue items and advances nextDueAt', () => {
    const r = { id: 'r', amount: 100, categoryId: 'bills', rule: { freq: 'monthly' as const, day: 1 }, nextDueAt: at('2026-10-31T17:00:00Z'), active: true };
    const { dueAts, nextDueAt } = dueOccurrences(r, at('2026-12-07T05:00:00Z'), tz);
    expect(dueAts).toEqual([at('2026-10-31T17:00:00Z'), at('2026-11-30T17:00:00Z')]); // Nov 1, Dec 1 local
    expect(nextDueAt).toBe(at('2026-12-31T17:00:00Z'));
    expect(dueOccurrences({ ...r, active: false }, at('2026-12-07T05:00:00Z'), tz).dueAts).toEqual([]);
  });

  it('autoContributionsDue mirrors the engine plan: remaining this cycle, capped by the target', () => {
    const now = at('2026-12-07T05:00:00Z');
    const cycle = getCycle(input().profile, now);
    const goal = { id: 'g', target: 1_000_000, saved: 900_000, priority: 1, auto: { amount: 300_000 }, createdAt: 0, milestonesHit: [] };
    expect(autoContributionsDue(input({ goals: [goal] }), cycle)).toEqual([{ goalId: 'g', amount: 100_000 }]);
    const g2 = { ...goal, saved: 0 };
    const made = { goalId: 'g', amount: 50_000, at: cycle.start };
    expect(autoContributionsDue(input({ goals: [g2], contributions: [made] }), cycle)).toEqual([{ goalId: 'g', amount: 250_000 }]);
    expect(autoContributionsDue(input({ goals: [{ ...g2, completedAt: now }] }), cycle)).toEqual([]);
  });

  it('needsReschedule only after onboarding, on missing tick or changed zone/notify', () => {
    const p = { timezone: tz, notify, onboarding: { done: true }, nextTickAt: 1 };
    expect(needsReschedule(undefined, { ...p, onboarding: { done: false }, nextTickAt: undefined })).toBe(false);
    expect(needsReschedule(p, { ...p, nextTickAt: undefined })).toBe(true);
    expect(needsReschedule(p, { ...p, nextTickAt: 2 })).toBe(false); // our own write: no loop
    expect(needsReschedule(p, { ...p, notify: { ...notify, dailyTime: '08:00' } })).toBe(true);
  });
});
