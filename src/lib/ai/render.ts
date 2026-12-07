// Template-bank renderer shared by browser, server and Functions. No React; only the English bank is bundled.
// Browser: `await loadBank(locale)` (one chunk per locale, cached) → renderWithBank / renderNotificationWith.
// Server / Functions: './banks.server' (all banks, synchronous renderSelection) and './notify'.
import { IntlMessageFormat } from 'intl-messageformat';
import type { Level, Snapshot, Trigger } from '@/engine/types';
import { localeMeta, locales, type Locale } from '@/i18n/locales';
import { formatDate, formatDateRange, formatMoney } from '@/lib/format';
import enJson from '../../../messages/ai/en.json';
import type { Bank } from './bank.schema';
import { BUILT_IN_CATEGORIES, PUSH_INTENTS, selectMood, selectTrigger, type BankMood, type IntentId, type Selection, type VarValue } from './intents';

export const EN: Bank = enJson;

/** Resolvers for names the bank can't know. Built-in category keys returned as-is get the bank's own label. */
export interface Labels {
  category(id: string): string;
  goal(id: string): string;
  recurring(id: string): string;
}

export interface RenderCtx {
  currency: string;
  timezone?: string; // IANA; device zone when omitted
  mood: BankMood;
  labels?: Partial<Labels>;
  recent?: readonly string[]; // variant ids shown lately: none of the last 10 repeats while another is left
  random?: () => number; // seed it for deterministic output
}

export interface Rendered {
  text: string;
  intent: IntentId;
  variant: string; // `${intent}:${mood}:${index}`
}

// Default: tokens the UI swaps for the user's own names (features/plip/refs.ts), so names never pass through here.
export const REF_LABELS: Labels = {
  category: (id) => `[[category:${id}]]`,
  goal: (id) => `[[goal:${id}]]`,
  recurring: (id) => `[[recurring:${id}]]`,
};

// ---------- bank loading (browser) ----------

const cache = new Map<string, Bank>([['en', EN]]);
const loading = new Map<string, Promise<Bank>>();

/** Fetch (once) and cache a locale's bank; resolves to English for unknown locales or on failure. */
export function loadBank(locale: string): Promise<Bank> {
  const hit = cache.get(locale);
  if (hit) return Promise.resolve(hit);
  if (!(locales as readonly string[]).includes(locale)) return Promise.resolve(EN);
  let p = loading.get(locale);
  if (!p) {
    p = import(`../../../messages/ai/${locale}.json`).then(
      (m: { default: Bank }) => (cache.set(locale, m.default), m.default),
      () => (loading.delete(locale), EN),
    );
    loading.set(locale, p);
  }
  return p;
}

/** The bank if it is already loaded (no fetch). */
export const cachedBank = (locale: string): Bank | undefined => cache.get(locale);

// ---------- rendering ----------

const BUILT_IN = new Set<string>(BUILT_IN_CATEGORIES);

function formatVars(vars: Record<string, VarValue>, bank: Bank, ctx: RenderCtx): Record<string, string | number> {
  const { locale } = bank;
  const labels = { ...REF_LABELS, ...ctx.labels };
  // First-strong isolates keep LTR amounts and names from scrambling RTL sentences.
  const iso = localeMeta[locale as Locale]?.dir === 'rtl' ? (s: string) => `⁨${s}⁩` : (s: string) => s;
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(vars)) {
    if (typeof v === 'number') out[k] = v;
    else if (typeof v === 'string') out[k] = iso(v);
    else if ('money' in v) out[k] = iso(formatMoney(v.money, ctx.currency, locale));
    else if ('date' in v) out[k] = iso(formatDate(v.date, locale, ctx.timezone));
    else if ('dateRange' in v) out[k] = iso(formatDateRange(v.dateRange[0], v.dateRange[1], locale, ctx.timezone));
    else if ('category' in v) {
      const raw = labels.category(v.category);
      out[k] = iso(BUILT_IN.has(raw) ? bank.labels.categories[raw as keyof Bank['labels']['categories']] : raw);
    } else if ('goal' in v) out[k] = iso(labels.goal(v.goal) || bank.labels.goal);
    else out[k] = iso(labels.recurring(v.recurring) || bank.labels.recurring);
  }
  return out;
}

const formats = new Map<string, IntlMessageFormat>();

// One ICU line with the selection's vars; throws on a malformed line or a missing var.
function formatLine(line: string, bank: Bank, vars: Record<string, VarValue>, ctx: RenderCtx): string {
  const key = `${bank.locale}\u0000${line}`;
  let f = formats.get(key);
  if (!f) formats.set(key, (f = new IntlMessageFormat(line, bank.locale)));
  return String(f.format(formatVars(vars, bank, ctx)));
}

function pickVariant(bank: Bank, intent: IntentId, mood: BankMood, ctx: RenderCtx) {
  const moods = bank.intents[intent];
  const m: BankMood = moods?.[mood]?.length ? mood : 'calm';
  const lines = moods?.[m] ?? [];
  if (!lines.length) return undefined;
  const recent = new Set((ctx.recent ?? []).slice(-10));
  const all = lines.map((_, i) => i);
  const fresh = all.filter((i) => !recent.has(`${intent}:${m}:${i}`));
  const pool = fresh.length ? fresh : all;
  const i = pool[Math.min(pool.length - 1, Math.floor((ctx.random ?? Math.random)() * pool.length))];
  return { line: lines[i], variant: `${intent}:${m}:${i}` };
}

/** Selection → one line from `bank` (its own locale), then English, then a placeholder-free English line. Never throws. */
export function renderWithBank(bank: Bank, sel: Selection, ctx: RenderCtx): Rendered {
  const attempts: Array<[Bank, Selection]> = [
    [bank, sel],
    [EN, sel],
    [EN, { intent: 'encourage.general', vars: {} }],
  ];
  for (const [b, s] of attempts) {
    try {
      const v = pickVariant(b, s.intent, ctx.mood, ctx);
      if (v) return { text: formatLine(v.line, b, s.vars, ctx), intent: s.intent, variant: v.variant };
    } catch (e) {
      console.warn(`ai: ${b.locale} ${s.intent} failed to render`, e);
    }
  }
  return { text: '', intent: sel.intent, variant: '' }; // unreachable: en encourage.general has no placeholders
}

// ---------- notifications ----------

export interface NotificationText {
  title: string;
  body: string;
}

export interface NotifyCtx {
  currency: string; // amounts in trigger.vars are minor units of this currency
  snapshot?: Snapshot; // adds days-to-payday / goal remaining; mood follows it when given
  timezone?: string;
  labels?: Partial<Labels>; // user names; default [[goal:id]]-style tokens (resolve with features/plip resolveRefs)
  recent?: readonly string[];
  random?: () => number;
}

const LEVEL_MOOD: Record<Level, BankMood> = { info: 'calm', reminder: 'calm', caution: 'caution', alert: 'alert', urgent: 'alert' };
const PUSH = new Set<string>(PUSH_INTENTS);

/** Trigger → { title, body } from `bank`. Never throws; English fallback; generic title 'Ripplewise'. */
export function renderNotificationWith(bank: Bank, trigger: Trigger, ctx: NotifyCtx): NotificationText {
  const sel = selectTrigger(trigger, ctx.snapshot);
  const rc: RenderCtx = { ...ctx, mood: ctx.snapshot ? selectMood(ctx.snapshot) : LEVEL_MOOD[trigger.level] };
  const titleIn = (b: Bank) => {
    const line = b.titles[sel.intent];
    if (!line) return undefined;
    try {
      return formatLine(line, b, sel.vars, rc);
    } catch (e) {
      console.warn(`ai: ${b.locale} title ${sel.intent} failed`, e);
    }
  };
  const title = (PUSH.has(sel.intent) && (titleIn(bank) ?? titleIn(EN))) || 'Ripplewise';
  return { title, body: renderWithBank(bank, sel, rc).text };
}
