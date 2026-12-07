import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';

/** The default container (MASTER.md §4 glass recipe). `as="section"` when it has its own heading. */
export function Card({
  as: Tag = 'div',
  className,
  ...rest
}: HTMLAttributes<HTMLElement> & { as?: 'div' | 'section' | 'article' | 'li' }) {
  return <Tag className={cn('glass rounded-lg p-5 @container', className)} {...rest} />;
}

export function CardTitle({ children, icon, action }: { children: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      {icon && <span className="text-ink-2 [&>svg]:size-5" aria-hidden>{icon}</span>}
      <h2 className="text-sm font-semibold text-ink-2">{children}</h2>
      {action && <div className="ms-auto">{action}</div>}
    </div>
  );
}
