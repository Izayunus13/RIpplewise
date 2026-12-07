// Locale-aware formatting and amount parsing. Pure Intl: runs in the browser, on the server and in Functions.
import { currencyDigits, fromMinor, toMinor, type Instant, type Money } from '@/engine';

// Intl constructors are slow; lists format hundreds of values.
function memo<O, T>(make: (locale: string, o: O) => T) {
  const cache = new Map<string, T>();
  return (locale: string, o: O): T => {
    const key = locale + JSON.stringify(o);
    let v = cache.get(key);
    if (v === undefined) cache.set(key, (v = make(locale, o)));
    return v;
  };
}
const nf = memo((l, o: Intl.NumberFormatOptions) => new Intl.NumberFormat(l, o));
const df = memo((l, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(l, o));
const rtf = memo((l, o: Intl.RelativeTimeFormatOptions) => new Intl.RelativeTimeFormat(l, o));

export interface MoneyOptions {
  compact?: boolean; // "Rp 1,5 jt", "$1.2K"
  signDisplay?: Intl.NumberFormatOptions['signDisplay'];
}

/** Minor units → localized currency string, using the app's minor-unit digits (IDR has none). */
export function formatMoney(minor: Money, currency: string, locale: string, { compact, signDisplay }: MoneyOptions = {}): string {
  const d = currencyDigits(currency);
  const o: Intl.NumberFormatOptions = compact
    ? { style: 'currency', currency, notation: 'compact', signDisplay }
    : { style: 'currency', currency, minimumFractionDigits: d, maximumFractionDigits: d, signDisplay };
  return nf(locale, o).format(fromMinor(minor, currency));
}

export const formatDate = (t: Instant, locale: string, timeZone?: string) => df(locale, { dateStyle: 'medium', timeZone }).format(t);

export const formatDayMonth = (t: Instant, locale: string, timeZone?: string) => df(locale, { day: 'numeric', month: 'short', timeZone }).format(t);

export const formatDateRange = (a: Instant, b: Instant, locale: string, timeZone?: string) =>
  df(locale, { day: 'numeric', month: 'short', timeZone }).formatRange(Math.min(a, b), Math.max(a, b));

export const formatTime = (t: Instant, locale: string, timeZone?: string) => df(locale, { timeStyle: 'short', timeZone }).format(t);

/** -1 → "yesterday", 0 → "today", 3 → "in 3 days". */
export const formatRelativeDays = (days: number, locale: string) => rtf(locale, { numeric: 'auto' }).format(days, 'day');

/** 0.8 → "80%". */
export const formatPercent = (ratio: number, locale: string) => nf(locale, { style: 'percent', maximumFractionDigits: 0 }).format(ratio);

// ---------- parsing ----------

// Zero code points of digit systems users may type: ASCII, Arabic-Indic, Persian/Urdu, Devanagari, Bengali, Thai, full-width.
const ZEROS = [0x30, 0x660, 0x6f0, 0x966, 0x9e6, 0xe50, 0xff10];
// Shorthand suffix → power of ten ("25k", "450rb", "1,5jt", "2m").
const SUFFIX: Record<string, number> = { k: 3, rb: 3, ribu: 3, jt: 6, juta: 6, m: 6 };

const toAscii = (s: string) =>
  s
    .replace(/\p{Nd}/gu, (ch) => {
      const cp = ch.codePointAt(0)!;
      const z = ZEROS.find((z) => cp >= z && cp <= z + 9);
      return z === undefined ? ch : String(cp - z);
    })
    .replace(/٫/g, '.') // Arabic decimal separator
    .replace(/٬/g, ','); // Arabic thousands separator

const decimalSep = (locale: string) => toAscii(nf(locale, {}).formatToParts(1.5).find((p) => p.type === 'decimal')?.value ?? '.');

const currencySymbols = (currency: string, locale: string) =>
  [
    currency,
    ...(['symbol', 'narrowSymbol'] as const).map(
      (currencyDisplay) => nf(locale, { style: 'currency', currency, currencyDisplay }).formatToParts(1).find((p) => p.type === 'currency')?.value ?? '',
    ),
  ]
    .filter(Boolean)
    .map((x) => x.toLowerCase())
    .sort((a, b) => b.length - a.length); // "us$" before "$"

/**
 * What a person typed → minor units, or null when it isn't a non-negative amount.
 * Understands the locale's separators, native digits, the currency symbol/code and k/rb/jt/m shorthands.
 * A lone separator followed by exactly 3 digits is a thousands separator when it isn't the locale's decimal
 * separator, or when the currency has no minor unit ("25.000" IDR = 25000 in any UI language).
 */
export function parseAmountInput(text: string, currency: string, locale: string): Money | null {
  let s = toAscii(text).toLowerCase();
  for (const sym of currencySymbols(currency, locale)) s = s.split(sym).join('');
  if (/[-−]/.test(s)) return null;
  s = s.replace(/[^\p{L}\d.,]/gu, ''); // spaces, nbsp, RLM, stray symbols
  const m = /^(\d[\d.,]*)(\p{L}*)$/u.exec(s);
  if (!m) return null;
  const [, num, suffix] = m;
  const shift = suffix ? SUFFIX[suffix] : 0;
  if (shift === undefined) return null;

  let int: string;
  let frac = '';
  const seps = [...new Set(num.replace(/\d/g, ''))];
  if (seps.length === 2) {
    const dec = num.lastIndexOf('.') > num.lastIndexOf(',') ? '.' : ',';
    const at = num.lastIndexOf(dec);
    int = num.slice(0, at).replace(/[.,]/g, '');
    frac = num.slice(at + 1);
  } else if (seps.length === 1) {
    const parts = num.split(seps[0]);
    const group = parts.length > 2 || (parts[1].length === 3 && (seps[0] !== decimalSep(locale) || (currencyDigits(currency) === 0 && !suffix)));
    int = group ? parts.join('') : parts[0];
    frac = group ? '' : parts[1];
  } else {
    int = num;
  }

  const all = int + frac.padEnd(shift, '0'); // shift the decimal point right by the suffix power
  int = all.slice(0, int.length + shift);
  frac = all.slice(int.length);
  try {
    return toMinor(frac ? `${int}.${frac}` : int, currency);
  } catch {
    return null; // out of range
  }
}
