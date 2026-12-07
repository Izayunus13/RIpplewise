'use client';
import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Search } from 'lucide-react';
import { localeMeta, locales, type Locale } from '@/i18n/locales';
import { cn } from '@/ui';

/** Searchable language list: native names (+ English for search), no flags. A radio group, so arrow keys work. */
export function LanguagePicker({ value, onChange }: { value: string; onChange: (l: Locale) => void }) {
  const t = useTranslations('Common');
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const s = q.trim().toLocaleLowerCase();
    return s ? locales.filter((l) => `${localeMeta[l].name} ${localeMeta[l].english} ${l}`.toLocaleLowerCase().includes(s)) : locales;
  }, [q]);

  return (
    <div className="grid gap-3">
      <label className="relative block">
        <span className="sr-only">{t('searchLanguages')}</span>
        <Search className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted" strokeWidth={1.75} aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('searchLanguages')}
          className="min-h-11 w-full rounded-sm border border-line bg-abyss/60 ps-10 pe-3 text-base text-ink placeholder:text-muted hover:border-highlight focus-visible:border-aqua"
        />
      </label>
      <fieldset className="grid max-h-[46dvh] gap-1 overflow-y-auto pe-1 sm:grid-cols-2">
        <legend className="sr-only">{t('language')}</legend>
        {shown.map((l) => (
          <label
            key={l}
            lang={l}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border border-transparent px-3 transition-colors duration-200 hover:bg-glass has-checked:border-aqua/60 has-checked:bg-aqua/12 has-focus-visible:outline-2 has-focus-visible:outline-focus"
          >
            <input type="radio" name="language" value={l} checked={value === l} onChange={() => onChange(l)} className="sr-only" />
            <span className="flex-1">
              <span className="block font-semibold">{localeMeta[l].name}</span>
              <span className="block text-sm text-muted" lang="en">{localeMeta[l].english}</span>
            </span>
            <Check className={cn('size-5 text-aqua', value !== l && 'invisible')} strokeWidth={2} aria-hidden />
          </label>
        ))}
        {!shown.length && <p className="p-3 text-ink-2">{t('noMatches')}</p>}
      </fieldset>
    </div>
  );
}
