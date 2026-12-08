'use client';
import { useMemo } from 'react';
import { useLocale } from 'next-intl';
import { useProfile } from '@/lib/data';
import { localeMeta, type Locale } from '@/i18n/locales';
import * as f from '@/lib/format';

/**
 * The one place UI code formats numbers and dates: binds lib/format to the active locale and the
 * profile's currency + timezone (fallbacks: locale default currency, browser timezone).
 */
export function useFmt() {
  const locale = useLocale() as Locale;
  const { data: profile } = useProfile();
  const currency = profile?.currency ?? localeMeta[locale]?.currency ?? 'USD';
  const timeZone = profile?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  return useMemo(
    () => ({
      locale,
      currency,
      timeZone,
      money: (minor: number) => f.formatMoney(minor, currency, locale),
      date: (t: number) => f.formatDate(t, locale, timeZone),
      dayMonth: (t: number) => f.formatDayMonth(t, locale, timeZone),
      range: (a: number, b: number) => f.formatDateRange(a, b, locale, timeZone),
      time: (t: number) => f.formatTime(t, locale, timeZone),
      relativeDays: (days: number) => f.formatRelativeDays(days, locale),
      percent: (ratio: number) => f.formatPercent(ratio, locale),
      parseAmount: (input: string) => f.parseAmountInput(input, currency, locale),
      groupAmount: (input: string) => f.groupAmountInput(input, currency, locale),
      amountText: (minor: number) => f.amountInputText(minor, currency, locale),
      amountDecimal: f.amountDecimal(locale),
    }),
    [locale, currency, timeZone],
  );
}

export type Fmt = ReturnType<typeof useFmt>;
