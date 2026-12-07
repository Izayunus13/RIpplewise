'use client';
import { useLocale, useTranslations } from 'next-intl';
import { Languages } from 'lucide-react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { localeMeta, locales, type Locale } from '@/i18n/locales';

/** Compact language switch for signed-out pages (signed-in users change language in Settings). */
export function LocaleSelect() {
  const t = useTranslations('Common');
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  return (
    <label className="relative inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm text-ink-2 hover:bg-glass">
      <Languages className="size-4" strokeWidth={1.75} aria-hidden />
      <span className="sr-only">{t('language')}</span>
      <select
        value={locale}
        onChange={(e) => router.replace(pathname, { locale: e.target.value as Locale })}
        className="cursor-pointer appearance-none bg-transparent pe-1 text-ink-2 outline-none"
      >
        {locales.map((l) => (
          <option key={l} value={l} lang={l} className="bg-deep text-ink">
            {localeMeta[l].name}
          </option>
        ))}
      </select>
    </label>
  );
}
