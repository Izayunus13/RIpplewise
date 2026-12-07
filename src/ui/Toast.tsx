'use client';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { cn } from './cn';

type Toast = { id: number; message: string; tone?: 'default' | 'alert'; action?: { label: string; onClick: () => void } };
type Push = (t: Omit<Toast, 'id'>) => void;

const Ctx = createContext<Push>(() => {});
export const useToast = () => useContext(Ctx);

/** One polite live region for the whole app; toasts auto-dismiss after 5 s (Undo stays reachable that long). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const next = useRef(0);
  const push = useCallback<Push>((t) => {
    const id = ++next.current;
    setItems((xs) => [...xs.slice(-2), { ...t, id }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 5000);
  }, []);

  return (
    <Ctx.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(88px+env(safe-area-inset-bottom))] z-[60] grid justify-items-center gap-2 px-4 lg:bottom-6"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              'glass pointer-events-auto flex min-h-12 w-full max-w-md items-center gap-3 rounded-md px-4 py-2 text-[15px] shadow-e3',
              'animate-[toast-in_320ms_var(--rw-motion-easing-emphasized)]',
              t.tone === 'alert' && 'border-alert/50',
            )}
          >
            <span className="flex-1">{t.message}</span>
            {t.action && (
              <button
                type="button"
                className="min-h-11 cursor-pointer rounded-sm px-3 font-bold text-aqua hover:bg-glass"
                onClick={() => {
                  t.action!.onClick();
                  setItems((xs) => xs.filter((x) => x.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
