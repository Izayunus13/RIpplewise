// Keeps every locale's message files in step with English. Safe to re-run; translated values are never touched.
// UI   messages/{locale}.json: keys missing from a locale get the English text and are listed in
//      messages/.untranslated.json (check-i18n warns on them; --strict fails); keys no longer in en are dropped.
// AI   messages/ai/{locale}.json: a missing bank is created from en (2 variants per cell, needsReview) so every
//      locale renders; translators then replace it. Existing banks are left alone.
// Usage: tsx scripts/translate-sync.ts [--accept <locale>]   (--accept: that locale's remaining English copies are intended)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Bank } from '../src/lib/ai/bank.schema';
import { locales } from '../src/i18n/locales';

type Json = { [k: string]: string | Json };
const root = join(__dirname, '..', 'messages');
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const write = (p: string, v: unknown, flag = 'w') => writeFileSync(p, JSON.stringify(v, null, 2) + '\n', { encoding: 'utf8', flag });
const argv = process.argv.slice(2);
const accept = argv.includes('--accept') ? argv[argv.indexOf('--accept') + 1] : undefined;

// en's shape and key order; the locale's string wins where it has one.
function merge(en: Json, loc: Json | undefined, prefix: string, copied: string[]): Json {
  const out: Json = {};
  for (const [k, v] of Object.entries(en)) {
    const key = prefix ? `${prefix}.${k}` : k;
    const l = loc?.[k];
    if (typeof v !== 'string') out[k] = merge(v, l && typeof l === 'object' ? l : undefined, key, copied);
    else if (typeof l === 'string') out[k] = l;
    else {
      out[k] = v;
      copied.push(key);
    }
  }
  return out;
}

function get(obj: Json, key: string): string | undefined {
  const v = key.split('.').reduce<string | Json | undefined>((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
  return typeof v === 'string' ? v : undefined;
}

const en: Json = read(join(root, 'en.json'));
const sidecarPath = join(root, '.untranslated.json');
const sidecar: { ui: Record<string, string[]> } = existsSync(sidecarPath) ? read(sidecarPath) : { ui: {} };
const enBank: Bank = read(join(root, 'ai', 'en.json'));
const report: string[] = [];

for (const locale of locales) {
  if (locale === 'en') continue;

  const file = join(root, `${locale}.json`);
  const before = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const copied: string[] = [];
  const merged = merge(en, before ? JSON.parse(before) : undefined, '', copied);
  if (JSON.stringify(merged, null, 2) + '\n' !== before) write(file, merged);
  const pending = locale === accept ? [] : [...new Set([...(sidecar.ui[locale] ?? []), ...copied])];
  sidecar.ui[locale] = pending.filter((k) => get(merged, k) !== undefined && get(merged, k) === get(en, k)).sort();
  if (sidecar.ui[locale].length) report.push(`ui ${locale}: ${sidecar.ui[locale].length} untranslated`);
  else delete sidecar.ui[locale];

  const bankFile = join(root, 'ai', `${locale}.json`);
  if (!existsSync(bankFile)) {
    const intents = Object.fromEntries(
      Object.entries(enBank.intents).map(([id, m]) => [id, { calm: m.calm.slice(0, 2), caution: m.caution.slice(0, 2), alert: m.alert.slice(0, 2) }]),
    );
    try {
      write(bankFile, { ...enBank, locale, needsReview: true, intents }, 'wx'); // wx: never overwrite a translator's file
      report.push(`ai ${locale}: created English placeholder bank`);
    } catch {
      /* written concurrently by a translator */
    }
  }
}

write(sidecarPath, sidecar);
console.log(report.length ? report.join('\n') : 'translate-sync: everything in step');
