'use client';
import { useTranslations } from 'next-intl';
import { localeMeta, locales, type Locale } from '@/i18n/locales';
import { SelectField } from '@/ui';

/**
 * Language dropdown (owner request 2026-12-08: one compact field instead of a long list). Native name first, English
 * after it, so either can be found by typing; no flags.
 */
export function LanguagePicker({ value, onChange }: { value: string; onChange: (l: Locale) => void }) {
  const t = useTranslations('Common');
  return (
    <SelectField label={t('language')} value={value} onChange={(e) => onChange(e.target.value as Locale)}>
      {locales.map((l) => (
        <option key={l} value={l} lang={l} className="bg-deep text-ink">
          {localeMeta[l].name === localeMeta[l].english ? localeMeta[l].name : `${localeMeta[l].name} — ${localeMeta[l].english}`}
        </option>
      ))}
    </SelectField>
  );
}
