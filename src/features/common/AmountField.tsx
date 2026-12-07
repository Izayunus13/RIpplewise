'use client';
import { useState, type ReactNode } from 'react';
import { currencyDigits } from '@/engine';
import { TextField } from '@/ui';
import { useFmt } from './useFmt';

/** Amount text state + parsed minor units (null = empty/invalid). */
export function useAmount(initialMinor?: number) {
  const fmt = useFmt();
  const [text, setText] = useState(() => (initialMinor != null ? String(initialMinor / 10 ** currencyDigits(fmt.currency)) : ''));
  const minor = text.trim() ? fmt.parseAmount(text) : null;
  return { text, setText, minor, fmt };
}

/** Money input with the currency code as a visible suffix; numeric keyboard on phones. */
export function AmountField({
  label,
  amount,
  error,
  hint,
  autoFocus,
  id,
}: {
  label: ReactNode;
  amount: ReturnType<typeof useAmount>;
  error?: ReactNode;
  hint?: ReactNode;
  autoFocus?: boolean;
  id?: string;
}) {
  return (
    <div className="relative">
      <TextField
        id={id}
        label={label}
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        value={amount.text}
        onChange={(e) => amount.setText(e.target.value)}
        className="tabular pe-16 text-lg font-bold"
        error={error}
        hint={hint}
      />
      <span className="pointer-events-none absolute end-3 top-[38px] text-sm font-semibold text-muted">{amount.fmt.currency}</span>
    </div>
  );
}
