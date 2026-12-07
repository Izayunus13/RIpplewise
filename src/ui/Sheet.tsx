'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './Button';
import { cn } from './cn';

/**
 * Bottom sheet on phones, centered dialog ≥ 640px. Native <dialog>.showModal() gives focus trapping,
 * Esc-to-close and an inert background for free.
 */
export function Sheet({
  open,
  onClose,
  title,
  closeLabel,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  closeLabel: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()} // click on the backdrop
      aria-labelledby={titleId}
      className={cn(
        'glass m-auto w-[min(560px,calc(100vw-32px))] max-h-[min(88dvh,820px)] overflow-y-auto rounded-xl p-0 text-ink shadow-e3',
        'max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]',
        'backdrop:bg-abyss/70 backdrop:backdrop-blur-sm',
        'open:animate-[sheet-in_320ms_var(--rw-motion-easing-emphasized)]',
        className,
      )}
    >
      <div className="sticky top-0 z-10 flex items-center gap-2 bg-deep/80 px-5 pt-4 pb-2 backdrop-blur-md">
        <h2 id={titleId} className="text-lg font-bold tracking-[-0.015em]">
          {title}
        </h2>
        <IconButton label={closeLabel} onClick={onClose} className="ms-auto">
          <X className="size-5" strokeWidth={1.75} />
        </IconButton>
      </div>
      <div className="px-5 pb-5">{children}</div>
    </dialog>
  );
}
