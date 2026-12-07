'use client';
import { useMemo, type ReactNode } from 'react';
import { useLocale } from 'next-intl';
import { SelectField } from '@/ui';

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** All ISO 4217 codes the runtime knows, labelled in the UI language ("Indonesian Rupiah (IDR)"). */
export function CurrencySelect({ label, value, onChange }: { label: ReactNode; value: string; onChange: (c: string) => void }) {
  const locale = useLocale();
  const options = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: 'currency' });
    return Intl.supportedValuesOf('currency')
      .map((c) => ({ c, label: `${names.of(c) ?? c} (${c})` }))
      .sort((a, b) => a.label.localeCompare(b.label, locale));
  }, [locale]);
  return (
    <SelectField label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.c} value={o.c}>
          {o.label}
        </option>
      ))}
    </SelectField>
  );
}

export function TimezoneSelect({ label, value, onChange, disabled }: { label: ReactNode; value: string; onChange: (tz: string) => void; disabled?: boolean }) {
  const zones = useMemo(() => {
    const all = Intl.supportedValuesOf('timeZone');
    return all.includes(value) ? all : [value, ...all]; // keep aliases like "Asia/Calcutta" selectable
  }, [value]);
  return (
    <SelectField label={label} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      {zones.map((z) => (
        <option key={z} value={z}>
          {z.replaceAll('_', ' ')}
        </option>
      ))}
    </SelectField>
  );
}
