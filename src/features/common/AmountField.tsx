'use client';
import { useState, type ChangeEvent, type ReactNode, type SetStateAction } from 'react';
import { TextField } from '@/ui';
import { useFmt, type Fmt } from './useFmt';

/**
 * onChange for an amount <input>: groups thousands as you type ("3000000" → "3.000.000" in id) and keeps the caret
 * after the same digit, so editing in the middle doesn't jump to the end.
 */
export function amountChange(fmt: Fmt, set: (text: string) => void) {
  return (e: ChangeEvent<HTMLInputElement>) => {
    const el = e.target;
    const raw = el.value;
    const next = fmt.groupAmount(raw);
    set(next);
    if (next === raw) return;
    const caret = el.selectionStart ?? raw.length;
    const atEnd = caret >= raw.length;
    const digitsBefore = raw.slice(0, caret).replace(/\D/g, '').length;
    requestAnimationFrame(() => {
      if (document.activeElement !== el) return;
      let i = 0;
      for (let n = 0; i < next.length && n < digitsBefore; i++) if (/\d/.test(next[i])) n++;
      const at = atEnd ? next.length : i;
      el.setSelectionRange(at, at);
    });
  };
}

/** Amount text state (grouped as typed) + parsed minor units (null = empty/invalid). */
export function useAmount(initialMinor?: number) {
  const fmt = useFmt();
  const [text, setRaw] = useState(() => (initialMinor != null ? fmt.amountText(initialMinor) : ''));
  // every write is regrouped, so the phone keypad (appends / backspaces) gets the same separators as typing
  const setText = (v: SetStateAction<string>) => setRaw((s) => fmt.groupAmount(typeof v === 'function' ? v(s) : v));
  const minor = text.trim() ? fmt.parseAmount(text) : null;
  return { text, setText, minor, fmt, onChange: amountChange(fmt, setRaw) };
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
        onChange={amount.onChange}
        className="tabular pe-16 text-lg font-bold"
        error={error}
        hint={hint}
      />
      <span className="pointer-events-none absolute end-3 top-[38px] text-sm font-semibold text-muted">{amount.fmt.currency}</span>
    </div>
  );
}
