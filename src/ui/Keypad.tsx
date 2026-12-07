'use client';
import { Delete } from 'lucide-react';

/**
 * Large on-screen digit pad for phones. The amount <input> stays the source of truth (physical keyboards
 * and screen readers type into it); the pad only appends/removes characters.
 */
export function Keypad({ onKey, decimal, backspaceLabel }: { onKey: (k: string) => void; decimal: string | null; backspaceLabel: string }) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', decimal ?? '000', '0', 'back'];
  return (
    <div className="grid grid-cols-3 gap-2" dir="ltr">
      {keys.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onKey(k)}
          aria-label={k === 'back' ? backspaceLabel : undefined}
          className="tabular grid min-h-13 cursor-pointer place-items-center rounded-md bg-glass text-xl font-bold text-ink transition-[transform,background-color] duration-200 hover:bg-glass-strong active:scale-[0.96]"
        >
          {k === 'back' ? <Delete className="size-6" strokeWidth={1.75} aria-hidden /> : k}
        </button>
      ))}
    </div>
  );
}
