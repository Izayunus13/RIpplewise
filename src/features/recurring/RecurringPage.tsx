'use client';
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Repeat, Trash2 } from 'lucide-react';
import { deleteRecurring, upsertRecurring, useCategories, useProfile, useRecurring, type Recurring, type RecurringRule } from '@/lib/data';
import { Button, Card, EmptyState, ErrorState, LoadingBlock, PageHeader, SelectField, Sheet, TextField, Toggle, useToast } from '@/ui';
import { AmountField, browserTimeZone, CategoryIcon, useAmount, useCategoryLabel, useFmt, type Fmt } from '@/features/common';

const days = Array.from({ length: 31 }, (_, i) => i + 1);

/** Localized weekday / month names straight from Intl (no translation keys needed). */
const weekdayName = (locale: string, wd: number) => new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(2023, 0, 1 + wd)); // 2023-01-01 was a Sunday
const monthName = (locale: string, m: number) => new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2023, m - 1, 1));

function useRuleText() {
  const t = useTranslations('Recurring');
  return (rule: RecurringRule, fmt: Fmt) =>
    rule.freq === 'monthly'
      ? t('rule.monthly', { day: rule.day })
      : rule.freq === 'weekly'
        ? t('rule.weekly', { weekday: weekdayName(fmt.locale, rule.weekday) })
        : t('rule.yearly', { day: rule.day, month: monthName(fmt.locale, rule.month) });
}

function RecurringForm({ initial, onDone }: { initial?: Recurring; onDone: () => void }) {
  const t = useTranslations('Recurring');
  const tc = useTranslations('Common');
  const toast = useToast();
  const label = useCategoryLabel();
  const cats = useCategories().data?.filter((c) => !c.archived) ?? [];
  const tz = useProfile().data?.timezone ?? browserTimeZone();
  const amount = useAmount(initial?.amount);
  const [name, setName] = useState(initial?.name ?? '');
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? '');
  const [rule, setRule] = useState<RecurringRule>(initial?.rule ?? { freq: 'monthly', day: 1 });
  const [active, setActive] = useState(initial?.active ?? true);
  const [errors, setErrors] = useState<{ name?: string; amount?: string; category?: string }>({});
  const cat = categoryId || cats.find((c) => c.key === 'bills')?.id || cats[0]?.id || '';

  function setFreq(freq: RecurringRule['freq']) {
    setRule(freq === 'monthly' ? { freq, day: 1 } : freq === 'weekly' ? { freq, weekday: 1 } : { freq, month: 1, day: 1 });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next = {
      name: name.trim() ? undefined : t('errors.name'),
      amount: amount.minor && amount.minor > 0 ? undefined : t('errors.amount'),
      category: cat ? undefined : t('errors.category'),
    };
    setErrors(next);
    if (next.name || next.amount || next.category) return;
    try {
      upsertRecurring({ id: initial?.id, name, amount: amount.minor!, categoryId: cat, rule, active }, tz).done.catch(() =>
        toast({ message: t('saveFailed'), tone: 'alert' }),
      );
      toast({ message: t('saved') });
      onDone();
    } catch {
      setErrors({ amount: t('saveFailed') });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <TextField label={t('name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} error={errors.name} placeholder={t('namePlaceholder')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <AmountField label={t('amount')} amount={amount} error={errors.amount} />
        <SelectField label={t('category')} value={cat} onChange={(e) => setCategoryId(e.target.value)} error={errors.category}>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {label(c)}
            </option>
          ))}
        </SelectField>
        <SelectField label={t('frequency')} value={rule.freq} onChange={(e) => setFreq(e.target.value as RecurringRule['freq'])}>
          {(['monthly', 'weekly', 'yearly'] as const).map((f) => (
            <option key={f} value={f}>
              {t(`freq.${f}`)}
            </option>
          ))}
        </SelectField>
        {rule.freq === 'weekly' ? (
          <SelectField label={t('weekday')} value={rule.weekday} onChange={(e) => setRule({ freq: 'weekly', weekday: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5, 6, 0].map((wd) => (
              <option key={wd} value={wd}>
                {weekdayName(amount.fmt.locale, wd)}
              </option>
            ))}
          </SelectField>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {rule.freq === 'yearly' && (
              <SelectField label={t('month')} value={rule.month} onChange={(e) => setRule({ ...rule, month: Number(e.target.value) })}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {monthName(amount.fmt.locale, m)}
                  </option>
                ))}
              </SelectField>
            )}
            <SelectField label={t('day')} value={rule.day} onChange={(e) => setRule({ ...rule, day: Number(e.target.value) })} hint={rule.day > 28 ? t('dayClamp') : undefined}>
              {days.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </SelectField>
          </div>
        )}
      </div>
      <Toggle label={t('active')} hint={t('activeHint')} checked={active} onChange={setActive} />
      <div className="flex flex-wrap justify-end gap-2">
        {initial && (
          <Button
            variant="ghost"
            className="me-auto text-alert"
            onClick={() => {
              deleteRecurring(initial.id).catch(() => toast({ message: t('deleteFailed'), tone: 'alert' }));
              toast({ message: t('deleted') });
              onDone();
            }}
          >
            <Trash2 className="size-5" strokeWidth={1.75} aria-hidden />
            {t('delete')}
          </Button>
        )}
        <Button variant="secondary" onClick={onDone}>
          {tc('cancel')}
        </Button>
        <Button type="submit">{t('save')}</Button>
      </div>
    </form>
  );
}

export function RecurringPage() {
  const t = useTranslations('Recurring');
  const tc = useTranslations('Common');
  const fmt = useFmt();
  const label = useCategoryLabel();
  const ruleText = useRuleText();
  const list = useRecurring();
  const cats = new Map((useCategories().data ?? []).map((c) => [c.id, c]));
  const [editing, setEditing] = useState<Recurring | 'new' | null>(null);

  const add = (
    <Button onClick={() => setEditing('new')}>
      <Plus className="size-5" strokeWidth={2} aria-hidden />
      {t('add')}
    </Button>
  );

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} action={add} />
      {list.loading ? (
        <LoadingBlock label={tc('loading')} />
      ) : list.error ? (
        <ErrorState title={tc('loadError')} body={list.error.message} />
      ) : !list.data?.length ? (
        <Card>
          <EmptyState icon={<Repeat strokeWidth={1.75} />} title={t('empty')} body={t('emptyBody')} action={add} />
        </Card>
      ) : (
        <ul className="stagger grid gap-3 md:grid-cols-2">
          {list.data.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setEditing(r)}
                className="glass flex w-full cursor-pointer items-center gap-3 rounded-lg p-4 text-start transition-shadow duration-200 hover:shadow-e3"
              >
                <CategoryIcon category={cats.get(r.categoryId)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {r.name}
                    {!r.active && <span className="ms-2 rounded-full bg-glass-strong px-2 py-0.5 text-xs text-muted">{t('paused')}</span>}
                  </span>
                  <span className="block truncate text-sm text-muted">
                    {ruleText(r.rule, fmt)} · {label(cats.get(r.categoryId))}
                  </span>
                  <span className="block text-sm text-ink-2">{t('next', { date: fmt.date(r.nextDueAt) })}</span>
                </span>
                <span className="tabular shrink-0 font-bold">{fmt.money(r.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? t('add') : t('edit')} closeLabel={tc('close')}>
        {editing && <RecurringForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </>
  );
}
