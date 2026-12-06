import type { Money } from './types';

/**
 * Minor-unit digits where everyday prices ignore the ISO 4217 minor unit (Intl/CLDR reports 2 for these).
 * JPY, KRW, VND, CLP, ISK already resolve to 0 via Intl; KWD/BHD/OMR resolve to 3.
 * Changing a value here is a DATA MIGRATION: stored amounts are minor units.
 */
export const DIGITS_OVERRIDE: Readonly<Record<string, number>> = { IDR: 0, HUF: 0, TWD: 0, PKR: 0 };

export function currencyDigits(code: string): number {
  return (
    DIGITS_OVERRIDE[code] ??
    (new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits as number)
  );
}

/** Decimal major amount ("12.5", 12.5) → integer minor units, half away from zero. Throws on anything else. */
export function toMinor(major: number | string, currency: string): Money {
  const digits = currencyDigits(currency);
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(major).trim());
  if (!m) throw new RangeError(`Invalid amount: ${major}`);
  const [, sign, int, frac = ''] = m;
  let v = Number(int + frac.slice(0, digits).padEnd(digits, '0'));
  if (frac.charCodeAt(digits) >= 53) v += 1; // next digit ≥ '5'
  if (!Number.isSafeInteger(v)) throw new RangeError(`Amount out of range: ${major}`);
  return sign ? 0 - v : v;
}

export function fromMinor(minor: Money, currency: string): number {
  return minor / 10 ** currencyDigits(currency);
}

/** Split `total` into `people` shares that differ by at most one minor unit and sum exactly to total. */
export function splitBill(total: Money, people: number): Money[] {
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(people) || people < 1) {
    throw new RangeError('splitBill needs a non-negative integer total and at least one person');
  }
  const base = Math.floor(total / people);
  const extra = total - base * people;
  return Array.from({ length: people }, (_, i) => base + (i < extra ? 1 : 0));
}

/** ceil(a / b) for non-negative integers a and positive integers b, exact below 2^53. */
export function ceilDiv(a: number, b: number): number {
  return Math.floor((a + b - 1) / b);
}
