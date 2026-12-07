// i18n gate: UI messages (messages/*.json) + AI banks (messages/ai/*.json).
// Usage: tsx scripts/check-i18n.ts [--locale xx] [--strict]   (--strict: untranslated copies fail instead of warn)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import { BankSchema, requiredVariants, type Bank } from '../src/lib/ai/bank.schema';
import { BANK_MOODS, INTENTS, INTENT_IDS, PUSH_INTENTS, type IntentId } from '../src/lib/ai/intents';
import { locales } from '../src/i18n/locales';

const root = join(__dirname, '..', 'messages');
const argv = process.argv.slice(2);
const only = argv.includes('--locale') ? argv[argv.indexOf('--locale') + 1] : undefined;
const strict = argv.includes('--strict');

const errors: string[] = [];
const warnings: string[] = [];
const err = (m: string) => errors.push(m);
const warn = (m: string) => (strict ? errors : warnings).push(m);

type Json = { [k: string]: string | Json };
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));

function flatten(obj: Json, prefix = '', out = new Map<string, string>()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out.set(key, v);
    else flatten(v, key, out);
  }
  return out;
}

// ICU argument names used by a message; throws on syntax errors (incl. plural without `other`).
function args(msg: string, locale: string): Set<string> {
  const out = new Set<string>();
  const walk = (els: MessageFormatElement[]) => {
    for (const el of els) {
      if (el.type === TYPE.literal || el.type === TYPE.pound) continue;
      if (el.type === TYPE.tag) {
        walk(el.children);
        continue;
      }
      out.add(el.value);
      if (el.type === TYPE.plural || el.type === TYPE.select) for (const o of Object.values(el.options)) walk(o.value);
    }
  };
  walk(parse(msg, { requiresOtherClause: true, locale: new Intl.Locale(locale) }));
  return out;
}

const same = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));

// ---------- UI messages ----------
const enUi = flatten(read(join(root, 'en.json')));
const untranslatedPath = join(root, '.untranslated.json');
const untranslated: { ui?: Record<string, string[]> } = existsSync(untranslatedPath) ? read(untranslatedPath) : {};

for (const [key, msg] of enUi) {
  try {
    args(msg, 'en');
  } catch (e) {
    err(`ui en: ${key}: ${(e as Error).message}`);
  }
}

for (const locale of locales) {
  if (locale === 'en' || (only && only !== locale)) continue;
  const file = join(root, `${locale}.json`);
  if (!existsSync(file)) {
    err(`ui ${locale}: messages/${locale}.json is missing`);
    continue;
  }
  const loc = flatten(read(file));
  const pending = new Set(untranslated.ui?.[locale] ?? []);
  let copies = 0;
  for (const [key, enMsg] of enUi) {
    const msg = loc.get(key);
    if (msg === undefined) {
      err(`ui ${locale}: missing key ${key}`);
      continue;
    }
    try {
      const a = args(msg, locale);
      const b = args(enMsg, 'en');
      if (!same(a, b)) err(`ui ${locale}: ${key}: placeholders {${[...a]}} ≠ en {${[...b]}}`);
    } catch (e) {
      err(`ui ${locale}: ${key}: ${(e as Error).message}`);
    }
    if (pending.has(key) && msg === enMsg) copies++;
  }
  for (const key of loc.keys()) if (!enUi.has(key)) warnings.push(`ui ${locale}: stale key ${key} (not in en)`);
  if (copies) warn(`ui ${locale}: ${copies} key(s) still untranslated (English copy)`);
}

// ---------- AI banks ----------
let enBank: Bank | undefined;
for (const locale of ['en', ...locales.filter((l) => l !== 'en')]) {
  if (only && only !== locale && locale !== 'en') continue;
  const file = join(root, 'ai', `${locale}.json`);
  if (!existsSync(file)) {
    err(`ai ${locale}: messages/ai/${locale}.json is missing`);
    continue;
  }
  const parsed = BankSchema.safeParse(read(file));
  if (!parsed.success) {
    err(`ai ${locale}: schema: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
    continue;
  }
  const bank = parsed.data;
  if (locale === 'en') enBank = bank;
  if (bank.locale !== locale) err(`ai ${locale}: "locale" field is ${bank.locale}`);
  const need = requiredVariants(locale);
  let copies = 0;
  let total = 0;

  for (const id of Object.keys(bank.intents)) if (!(id in INTENTS)) err(`ai ${locale}: unknown intent ${id}`);
  for (const id of INTENT_IDS) {
    const entry = bank.intents[id];
    if (!entry) {
      err(`ai ${locale}: missing intent ${id}`);
      continue;
    }
    const allowed = new Set<string>(INTENTS[id]);
    for (const mood of BANK_MOODS) {
      const lines = entry[mood];
      if (lines.length < need) err(`ai ${locale}: ${id}.${mood}: ${lines.length} variant(s), need ${need}`);
      lines.forEach((line, i) => {
        total++;
        if (enBank && locale !== 'en' && enBank.intents[id]?.[mood]?.includes(line)) copies++;
        try {
          const extra = [...args(line, locale)].filter((a) => !allowed.has(a));
          if (extra.length) err(`ai ${locale}: ${id}.${mood}[${i}]: unknown placeholder(s) {${extra}}; allowed {${[...allowed]}}`);
        } catch (e) {
          err(`ai ${locale}: ${id}.${mood}[${i}]: ${(e as Error).message}`);
        }
      });
    }
  }
  for (const id of PUSH_INTENTS) {
    const title = bank.titles[id];
    if (!title) {
      err(`ai ${locale}: missing push title for ${id}`);
      continue;
    }
    try {
      const extra = [...args(title, locale)].filter((a) => !(INTENTS[id as IntentId] as readonly string[]).includes(a));
      if (extra.length) err(`ai ${locale}: title ${id}: unknown placeholder(s) {${extra}}`);
    } catch (e) {
      err(`ai ${locale}: title ${id}: ${(e as Error).message}`);
    }
  }
  if (copies) warn(`ai ${locale}: ${copies}/${total} line(s) identical to English (untranslated)`);
}

// ---------- report ----------
for (const w of warnings) console.warn(`warn  ${w}`);
for (const e of errors) console.error(`FAIL  ${e}`);
console.log(`\ni18n: ${errors.length} error(s), ${warnings.length} warning(s)${only ? ` (locale ${only})` : ''}${strict ? ' [strict]' : ''}`);
process.exit(errors.length ? 1 : 0);
