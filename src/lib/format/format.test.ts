import { describe, expect, it } from 'vitest';
import { amountInputText, formatDateRange, formatMoney, formatPercent, formatRelativeDays, groupAmountInput, parseAmountInput } from './index';

const sp = (s: string) => s.replace(/[\s  ]/g, ' ');

describe('formatMoney', () => {
  it('uses app minor-unit digits', () => {
    expect(sp(formatMoney(2_500_000, 'IDR', 'id'))).toBe('Rp 2.500.000');
    expect(formatMoney(1250, 'USD', 'en')).toBe('$12.50');
    expect(sp(formatMoney(123456, 'EUR', 'de'))).toBe('1.234,56 €');
    expect(formatMoney(-500, 'USD', 'en', { signDisplay: 'always' })).toBe('-$5.00');
  });
  it('compacts', () => {
    expect(sp(formatMoney(1_500_000, 'IDR', 'id', { compact: true }))).toBe('Rp 1,5 jt');
  });
});

describe('other formatters', () => {
  it('formats', () => {
    expect(formatPercent(0.8, 'en')).toBe('80%');
    expect(formatRelativeDays(1, 'en')).toBe('tomorrow');
    const d = Date.UTC(2026, 11, 18);
    expect(sp(formatDateRange(d + 6 * 86_400_000, d, 'en', 'UTC'))).toBe('Dec 18 – 24');
  });
});

describe('parseAmountInput', () => {
  it.each([
    ['25.000', 'IDR', 'id', 25_000],
    ['25.000', 'IDR', 'en', 25_000],
    ['Rp 25.000', 'IDR', 'id', 25_000],
    ['450rb', 'IDR', 'id', 450_000],
    ['1,5jt', 'IDR', 'id', 1_500_000],
    ['2 JT', 'IDR', 'id', 2_000_000],
    ['1.5k', 'USD', 'en', 150_000],
    ['12.50', 'USD', 'en', 1250],
    ['1,500', 'USD', 'en', 150_000],
    ['12,50', 'EUR', 'de', 1250],
    ['1.234,56 €', 'EUR', 'de', 123_456],
    ['1 234,5', 'EUR', 'fr', 123_450],
    ['1,00,000', 'INR', 'hi', 10_000_000],
    ['٢٥٠', 'SAR', 'ar', 25_000],
    ['0', 'USD', 'en', 0],
  ])('%s %s %s → %d', (text, cur, loc, minor) => expect(parseAmountInput(text, cur, loc)).toBe(minor));

  it.each(['', 'abc', '-5', '5x', 'k', '1e5'])('rejects %j', (text) => expect(parseAmountInput(text, 'USD', 'en')).toBeNull());

  it('round-trips formatMoney in every script', () => {
    for (const [cur, loc] of [['USD', 'en'], ['IDR', 'id'], ['EUR', 'de'], ['EUR', 'fr'], ['BRL', 'pt-BR'], ['SAR', 'ar'], ['PKR', 'ur'], ['INR', 'hi'], ['BDT', 'bn'], ['THB', 'th'], ['JPY', 'ja'], ['KRW', 'ko'], ['RUB', 'ru'], ['PLN', 'pl'], ['VND', 'vi'], ['CNY', 'zh-Hans']]) {
      expect(parseAmountInput(formatMoney(12_345_600, cur, loc), cur, loc), `${cur} ${loc}`).toBe(12_345_600);
    }
  });
});

describe('groupAmountInput', () => {
  it.each([
    ['3000000', 'IDR', 'id', '3.000.000'],
    ['3.000.0000', 'IDR', 'id', '30.000.000'], // a digit typed after the last group regroups
    ['3000000', 'IDR', 'en', '3,000,000'],
    ['1234.5', 'USD', 'en', '1,234.5'],
    ['1234.', 'USD', 'en', '1,234.'], // the decimal point being typed stays
    ['12.345', 'USD', 'en', '12.34'], // capped at the currency's minor digits
    ['1234567,89', 'EUR', 'de', '1.234.567,89'],
    ['1000000', 'INR', 'hi', '10,00,000'],
    ['1000', 'PLN', 'pl', '1000'], // Polish groups from five digits
    ['007', 'USD', 'en', '7'],
    ['450rb', 'IDR', 'id', '450rb'], // shorthand is left as typed
    ['', 'USD', 'en', ''],
  ])('%s %s %s → %s', (text, cur, loc, out) => expect(groupAmountInput(text, cur, loc)).toBe(out));

  it('stays readable by the parser in every locale', () => {
    for (const [cur, loc] of [['USD', 'en'], ['IDR', 'id'], ['EUR', 'de'], ['EUR', 'fr'], ['BRL', 'pt-BR'], ['SAR', 'ar'], ['PKR', 'ur'], ['INR', 'hi'], ['BDT', 'bn'], ['THB', 'th'], ['JPY', 'ja'], ['RUB', 'ru'], ['PLN', 'pl'], ['VND', 'vi']]) {
      expect(parseAmountInput(groupAmountInput('12345678', cur, loc), cur, loc), `${cur} ${loc}`).toBe(parseAmountInput('12345678', cur, loc));
      expect(parseAmountInput(amountInputText(12_345_600, cur, loc), cur, loc), `${cur} ${loc} initial`).toBe(12_345_600);
    }
  });
});
