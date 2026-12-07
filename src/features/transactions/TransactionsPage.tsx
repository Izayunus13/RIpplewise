'use client';
import { useDeferredValue, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ReceiptText, Search, Trash2 } from 'lucide-react';
import { dayKey } from '@/engine';
import { addTransaction, deleteTransaction, useCategories, useTransactions, type Transaction } from '@/lib/data';
import { Link } from '@/i18n/navigation';
import { Button, buttonClass, Card, EmptyState, ErrorState, LoadingBlock, PageHeader, SelectField, Sheet, TextField, useToast } from '@/ui';
import { fromLocalInput, useCategoryLabel, useFmt } from '@/features/common';
import { TransactionForm } from './TransactionForm';
import { TransactionRow } from './TransactionRow';

const DAY = 86_400_000;

export function TransactionsPage() {
  const t = useTranslations('Transactions');
  const tc = useTranslations('Common');
  const fmt = useFmt();
  const toast = useToast();
  const label = useCategoryLabel();
  const [categoryId, setCategoryId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const search = useDeferredValue(q);
  const [editing, setEditing] = useState<Transaction | null>(null);

  const fromMs = fromLocalInput(from);
  const toMs = fromLocalInput(to);
  const tx = useTransactions({ categoryId: categoryId || undefined, from: fromMs, to: toMs === undefined ? undefined : toMs + DAY, search });
  const cats = useCategories();
  const byId = useMemo(() => new Map((cats.data ?? []).map((c) => [c.id, c])), [cats.data]);

  const groups = useMemo(() => {
    const m = new Map<string, Transaction[]>();
    for (const x of tx.data ?? []) {
      const k = dayKey(x.occurredAt, fmt.timeZone);
      m.set(k, [...(m.get(k) ?? []), x]);
    }
    return [...m.values()];
  }, [tx.data, fmt.timeZone]);

  function remove(x: Transaction) {
    setEditing(null);
    deleteTransaction(x.id).catch(() => toast({ message: t('deleteFailed'), tone: 'alert' }));
    toast({
      message: t('deleted'),
      action: {
        label: t('undo'),
        // shortcut: undo re-adds a copy (new id, source "manual"); fine for manual entries, revisit if recurring links matter.
        onClick: () => addTransaction({ kind: x.kind, amount: x.amount, categoryId: x.categoryId, note: x.note, occurredAt: x.occurredAt, oneTime: x.oneTime }),
      },
    });
  }

  const filtered = !!(categoryId || from || to || q);

  return (
    <>
      <PageHeader title={t('title')} action={<Link href="/add" className={buttonClass('primary')}>{t('add')}</Link>} />

      <Card className="mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4" role="search" aria-label={t('filters')}>
        <div className="relative sm:col-span-2 lg:col-span-1">
          <TextField label={t('search')} type="search" value={q} onChange={(e) => setQ(e.target.value)} className="ps-10" />
          <Search className="pointer-events-none absolute start-3 top-[38px] size-5 text-muted" strokeWidth={1.75} aria-hidden />
        </div>
        <SelectField label={t('category')} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">{t('allCategories')}</option>
          {(cats.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {label(c)}
            </option>
          ))}
        </SelectField>
        <TextField label={t('from')} type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        <TextField label={t('to')} type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
      </Card>

      {tx.loading ? (
        <LoadingBlock label={tc('loading')} rows={5} />
      ) : tx.error ? (
        <ErrorState title={tc('loadError')} body={tx.error.message} />
      ) : !groups.length ? (
        <Card>
          <EmptyState
            icon={<ReceiptText strokeWidth={1.75} />}
            title={filtered ? t('emptyFiltered') : t('empty')}
            body={filtered ? undefined : t('emptyBody')}
            action={
              filtered ? (
                <Button variant="secondary" onClick={() => (setCategoryId(''), setFrom(''), setTo(''), setQ(''))}>
                  {t('clearFilters')}
                </Button>
              ) : (
                <Link href="/add" className={buttonClass('primary')}>
                  {t('add')}
                </Link>
              )
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4">
          {groups.map((g) => {
            const total = g.reduce((s, x) => s + (x.kind === 'expense' ? x.amount : 0), 0);
            return (
              <Card as="section" key={g[0].id} className="p-3" aria-label={fmt.date(g[0].occurredAt)}>
                <h2 className="flex items-baseline justify-between px-2 pt-1 pb-2 text-sm font-semibold text-ink-2">
                  <span>{fmt.date(g[0].occurredAt)}</span>
                  {total > 0 && <span className="tabular">{t('dayTotal', { amount: fmt.money(total) })}</span>}
                </h2>
                <ul>
                  {g.map((x) => (
                    <li key={x.id}>
                      <TransactionRow tx={x} category={byId.get(x.categoryId)} fmt={fmt} onSelect={() => setEditing(x)} />
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      )}

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={t('edit')} closeLabel={tc('close')}>
        {editing && (
          <div className="grid gap-3">
            <TransactionForm key={editing.id} initial={editing} onDone={() => setEditing(null)} />
            <Button variant="ghost" className="text-alert" onClick={() => remove(editing)}>
              <Trash2 className="size-5" strokeWidth={1.75} aria-hidden />
              {t('delete')}
            </Button>
          </div>
        )}
      </Sheet>
    </>
  );
}
