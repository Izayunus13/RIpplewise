'use client';
import { useTranslations } from 'next-intl';
import type { Category, Transaction } from '@/lib/data';
import { cn } from '@/ui';
import { CategoryIcon, useCategoryLabel, type Fmt } from '@/features/common';

export function TransactionRow({ tx, category, fmt, onSelect }: { tx: Transaction; category?: Category; fmt: Fmt; onSelect?: () => void }) {
  const t = useTranslations('Transactions');
  const label = useCategoryLabel();
  const sign = tx.kind === 'income' ? '+' : '−';
  const body = (
    <>
      <CategoryIcon category={category} />
      <span className="min-w-0 flex-1 text-start">
        <span className="block truncate font-semibold">{tx.note || label(category)}</span>
        <span className="block truncate text-sm text-muted">
          {tx.note ? `${label(category)} · ` : ''}
          {fmt.time(tx.occurredAt)}
          {tx.oneTime ? ` · ${t('oneTime')}` : ''}
          {tx.source === 'recurring' ? ` · ${t('recurring')}` : ''}
        </span>
      </span>
      <span className={cn('tabular shrink-0 font-bold', tx.kind === 'income' && 'text-safe')}>
        <span aria-hidden>{sign}</span>
        <span className="sr-only">{t(tx.kind)} </span>
        {fmt.money(tx.amount)}
      </span>
    </>
  );
  return onSelect ? (
    <button type="button" onClick={onSelect} className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 transition-colors duration-200 hover:bg-glass">
      {body}
    </button>
  ) : (
    <div className="flex min-h-14 items-center gap-3 px-2 py-2">{body}</div>
  );
}
