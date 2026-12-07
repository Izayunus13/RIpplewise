import { describe, expect, it } from 'vitest';
import type { Trigger } from '@/engine/types';
import { bankFor, renderSelection } from './banks.server';
import { INTENT_IDS, INTENTS, type IntentId, type VarValue } from './intents';
import { renderNotification } from './notify';
import { EN, renderWithBank } from './render';

const ctx = { currency: 'IDR', timezone: 'Asia/Jakarta', mood: 'calm' as const, random: () => 0 };
const sample: Record<string, VarValue> = {
  amount: { money: 25_000 }, left: { money: 10_000 }, over: { money: 5_000 }, short: { money: 1_000 }, target: { money: 1_000_000 },
  perDay: { money: 2_000 }, total: { money: 90_000 }, each: { money: 30_000 }, spent: { money: 70_000 }, saved: { money: 20_000 },
  date: { date: Date.UTC(2026, 11, 24) }, range: { dateRange: [Date.UTC(2026, 11, 22), Date.UTC(2026, 11, 27)] },
  days: 3, people: 3, percent: 40, category: { category: 'food' }, goal: { goal: 'g1' }, name: { recurring: 'r1' }, start: '22:00', end: '07:00',
};
const varsFor = (id: IntentId) => Object.fromEntries((INTENTS[id] as readonly string[]).map((k) => [k, sample[k]]));

describe('renderSelection', () => {
  it('is deterministic with a seeded RNG and localizes vars', () => {
    const r = renderSelection('id', { intent: 'expense.logged', vars: varsFor('expense.logged') }, ctx);
    expect(r).toEqual(renderSelection('id', { intent: 'expense.logged', vars: varsFor('expense.logged') }, ctx));
    expect(r.variant).toBe('expense.logged:calm:0');
    expect(r.text.replace(/\s/g, ' ')).toContain('Rp 25.000');
    expect(r.text).toContain('[[category:food]]'); // default: token for the UI
    const keyed = renderSelection('id', { intent: 'expense.logged', vars: varsFor('expense.logged') }, { ...ctx, labels: { category: (id) => id } });
    expect(keyed.text).toContain('Makan & minum'); // resolver returned a built-in key → bank label
  });

  it('skips the last 10 variants while another is left', () => {
    const recent = [0, 1, 2, 3, 4].map((i) => `tip.food:calm:${i}`);
    expect(renderSelection('en', { intent: 'tip.food', vars: {} }, { ...ctx, recent }).variant).toBe('tip.food:calm:5');
  });

  it('leaves user names as tokens and isolates vars in RTL', () => {
    const r = renderSelection('ar', { intent: 'goal.done', vars: { goal: { goal: 'g1' } } }, ctx);
    expect(r.text).toContain('⁨[[goal:g1]]⁩');
  });

  it('falls back to English, never throws', () => {
    const broken = { ...EN, locale: 'id', intents: { ...EN.intents, 'tip.food': { calm: ['{oops, plural, one {x}}'], caution: [], alert: [] } } };
    expect(renderWithBank(broken, { intent: 'tip.food', vars: {} }, ctx).text).toBe(EN.intents['tip.food'].calm[0]);
    expect(renderSelection('xx', { intent: 'goal.done', vars: {} }, ctx).text).toBeTruthy(); // missing var → encourage.general
  });

  it('renders every intent in every bank', () => {
    for (const locale of ['en', 'id', 'ar', 'ru', 'ja']) {
      const bank = bankFor(locale);
      for (const id of INTENT_IDS) {
        for (const mood of ['calm', 'caution', 'alert'] as const) {
          bank.intents[id][mood].forEach((_, i) => {
            const r = renderSelection(locale, { intent: id, vars: varsFor(id) }, { ...ctx, mood, random: () => i / bank.intents[id][mood].length });
            expect(r.variant, `${locale} ${id}`).toBe(`${id}:${mood}:${i}`);
          });
        }
      }
    }
  });
});

describe('renderNotification', () => {
  const t = (over: Partial<Trigger>): Trigger => ({ key: 'k', kind: 'daily-reminder', level: 'reminder', vars: {}, ...over });
  it('handles the daily reminder without a snapshot', () => {
    expect(renderNotification('id', t({}), { currency: 'IDR' }).title).toBe('Cek harian');
  });
  it('formats recurring amounts (minor units) with the currency', () => {
    const n = renderNotification('en', t({ kind: 'recurring-due', subjectId: 'r1', vars: { amount: 1999, days: 1 } }), { currency: 'USD' });
    expect(n.title).toBe('[[recurring:r1]] due tomorrow');
    expect(n.body).toContain('$19.99');
  });
  it('uses trigger vars for category alerts', () => {
    const n = renderNotification('en', t({ kind: 'category', level: 'alert', subjectId: 'food', vars: { spent: 120_00, budget: 100_00, percent: 120 } }), { currency: 'USD' });
    expect(n.body).toContain('$20.00');
  });
});
