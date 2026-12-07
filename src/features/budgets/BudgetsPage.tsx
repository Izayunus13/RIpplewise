'use client';
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Pencil, Wallet } from 'lucide-react';
import { setBudget, useBudgets, useCategories, useSnapshot, type Category } from '@/lib/data';
import { BudgetBar, Button, Card, EmptyState, ErrorState, IconButton, LoadingBlock, PageHeader, Sheet, StateBadge, toneFor, useToast } from '@/ui';
import { AmountField, CategoryIcon, useAmount, useCategoryLabel, useFmt } from '@/features/common';

function BudgetEditor({ category, current, onDone }: { category: Category; current?: number; onDone: () => void }) {
  const t = useTranslations('Budgets');
  const toast = useToast();
  const amount = useAmount(current);
  const [error, setError] = useState<string>();

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = amount.text.trim() ? amount.minor : 0; // empty = remove the budget
    if (value === null || value < 0) return setError(t('errors.amount'));
    setBudget(category.id, value).catch(() => toast({ message: t('saveFailed'), tone: 'alert' }));
    toast({ message: value ? t('saved') : t('removed') });
    onDone();
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <AmountField label={t('perCycle')} amount={amount} error={error} hint={t('emptyRemoves')} autoFocus />
      <Button type="submit" size="lg">
        {t('save')}
      </Button>
    </form>
  );
}

export function BudgetsPage() {
  const t = useTranslations('Budgets');
  const tc = useTranslations('Common');
  const fmt = useFmt();
  const label = useCategoryLabel();
  const cats = useCategories();
  const budgets = useBudgets();
  const snap = useSnapshot().data;
  const [editing, setEditing] = useState<Category | null>(null);

  const budgetOf = new Map((budgets.data ?? []).map((b) => [b.categoryId, b.amount]));
  const spentOf = new Map((snap?.categories ?? []).map((c) => [c.categoryId, c.spent]));
  const total = [...budgetOf.values()].reduce((a, b) => a + b, 0);
  const loading = cats.loading || budgets.loading;
  const error = cats.error ?? budgets.error;
  const active = (cats.data ?? []).filter((c) => !c.archived);

  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={snap ? t('summary', { budgeted: fmt.money(total), income: fmt.money(snap.income) }) : undefined}
      />
      {loading ? (
        <LoadingBlock label={tc('loading')} rows={5} />
      ) : error ? (
        <ErrorState title={tc('loadError')} body={error.message} />
      ) : !active.length ? (
        <Card>
          <EmptyState icon={<Wallet strokeWidth={1.75} />} title={t('empty')} />
        </Card>
      ) : (
        <ul className="stagger grid gap-3 md:grid-cols-2">
          {active.map((c) => {
            const budget = budgetOf.get(c.id);
            const spent = spentOf.get(c.id) ?? 0;
            const ratio = budget ? spent / budget : 0;
            const tone = toneFor(ratio);
            return (
              <Card as="li" key={c.id} className="flex items-center gap-3 p-4">
                <CategoryIcon category={c} />
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2">
                    <span className="truncate font-semibold">{label(c)}</span>
                    <span className="tabular text-sm text-ink-2">
                      {budget ? `${fmt.money(spent)} / ${fmt.money(budget)}` : t('noBudget', { spent: fmt.money(spent) })}
                    </span>
                  </div>
                  {budget ? (
                    <>
                      <BudgetBar ratio={ratio} label={t('bar', { category: label(c), percent: fmt.percent(ratio) })} />
                      {ratio >= 0.5 && (
                        <div className="mt-2">
                          <StateBadge tone={tone}>{t(`state.${tone}`)}</StateBadge>
                        </div>
                      )}
                    </>
                  ) : null}
                </div>
                <IconButton label={t('edit', { category: label(c) })} onClick={() => setEditing(c)}>
                  <Pencil className="size-5" strokeWidth={1.75} />
                </IconButton>
              </Card>
            );
          })}
        </ul>
      )}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing ? t('edit', { category: label(editing) }) : ''} closeLabel={tc('close')}>
        {editing && <BudgetEditor key={editing.id} category={editing} current={budgetOf.get(editing.id)} onDone={() => setEditing(null)} />}
      </Sheet>
    </>
  );
}
