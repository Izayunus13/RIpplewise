import type { ReactNode } from 'react';
import { CloudOff } from 'lucide-react';
import { cn } from './cn';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('rounded-md bg-glass-strong motion-safe:animate-pulse', className)} />;
}

/** Loading placeholder for a whole screen region; announces once to screen readers. */
export function LoadingBlock({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="grid gap-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={i === 0 ? 'h-28' : 'h-16'} />
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-2 px-4 py-10 text-center">
      {icon && <div className="mb-1 grid size-14 place-items-center rounded-full bg-violet/15 text-violet [&>svg]:size-7" aria-hidden>{icon}</div>}
      <p className="text-lg font-bold">{title}</p>
      {body && <p className="max-w-sm text-ink-2">{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function ErrorState({ title, body, action }: { title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <div role="alert" className="grid justify-items-center gap-2 rounded-lg border border-alert/40 bg-alert-tint px-4 py-8 text-center">
      <CloudOff className="size-7 text-alert" strokeWidth={1.75} aria-hidden />
      <p className="font-bold">{title}</p>
      {body && <p className="max-w-sm text-sm text-ink-2">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl font-extrabold tracking-[-0.02em] text-balance lg:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-ink-2">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

/** Plip's speech bubble. The text is mirrored into an aria-live region by the caller when it changes. */
export function SpeechBubble({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('relative rounded-[18px] rounded-es-md border border-violet/35 bg-violet/14 px-4 py-3 text-[15px] leading-relaxed', className)}>
      {children}
    </div>
  );
}
