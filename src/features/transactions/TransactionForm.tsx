'use client';
import { useMemo, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { canAfford, currencyDigits, type EngineInput } from '@/engine';
import { addTransaction, updateTransaction, useCategories, useEngineInput, useNow, useSnapshot, type Transaction } from '@/lib/data';
import { useScene } from '@/three';
import { Button, cn, EmptyState, ErrorState, Keypad, LoadingBlock, StateBadge, TextField, Toggle, useToast } from '@/ui';
import { CategoryGrid, fromLocalInput, toLocalInput, useAmount } from '@/features/common';
import { usePlipLine } from '@/features/plip';

/** Categories ordered recents-first (from the engine's 100-day history), then by the user's order. */
function useOrderedCategories(input: EngineInput | null | undefined) {
  const cats = useCategories();
  const data = useMemo(() => {
    const active = (cats.data ?? []).filter((c) => !c.archived);
    const recent = [...new Set((input?.transactions ?? []).slice().sort((a, b) => b.occurredAt - a.occurredAt).map((t) => t.categoryId))];
    const rank = (id: string) => (recent.includes(id) ? recent.indexOf(id) : 1000);
    return active.slice().sort((a, b) => rank(a.id) - rank(b.id) || a.order - b.order);
  }, [cats.data, input]);
  return { ...cats, data };
}

/**
 * Add / edit a transaction. Fast path: amount (autofocus) → category (last one preselected) → Save.
 * Writes are optimistic (Firestore offline cache), so Save closes immediately.
 */
export function TransactionForm({ initial, onDone }: { initial?: Transaction; onDone: () => void }) {
  const t = useTranslations('AddTx');
  const tc = useTranslations('Common');
  const toast = useToast();
  const input = useEngineInput();
  const snapshot = useSnapshot().data;
  const cats = useOrderedCategories(input.data);
  const line = usePlipLine();
  const setBubble = useScene((s) => s.setBubble);
  const amount = useAmount(initial?.amount);
  const fmt = amount.fmt;
  const now = useNow(); // live "now" for the timestamp field and the impact preview

  const [kind, setKind] = useState<'expense' | 'income'>(initial?.kind ?? 'expense');
  const [categoryId, setCategoryId] = useState<string | undefined>(initial?.categoryId);
  const [note, setNote] = useState(initial?.note ?? '');
  const [oneTime, setOneTime] = useState(initial?.oneTime ?? false);
  const [when, setWhen] = useState<string | null>(initial ? toLocalInput(initial.occurredAt) : null); // null = "now" (live)
  const [error, setError] = useState<string | null>(null);
  const category = categoryId ?? cats.data[0]?.id;

  const digits = currencyDigits(fmt.currency);
  const decimal = digits ? (new Intl.NumberFormat(fmt.locale).formatToParts(1.1).find((p) => p.type === 'decimal')?.value ?? '.') : null;
  const onKey = (k: string) =>
    amount.setText((s) => (k === 'back' ? s.slice(0, -1) : k === decimal && s.includes(k) ? s : (s + k).replace(/^0+(?=\d)/, '')));

  const afford = useMemo(() => {
    if (kind !== 'expense' || !amount.minor || !input.data || initial) return null;
    try {
      return canAfford(input.data, amount.minor, now);
    } catch {
      return null;
    }
  }, [kind, amount.minor, input.data, initial, now]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!amount.minor || amount.minor <= 0) return setError(t('errors.amount'));
    if (!category) return setError(t('errors.category'));
    const occurredAt = (when && fromLocalInput(when)) || Date.now();
    const draft = { kind, amount: amount.minor, categoryId: category, note: note.trim() || undefined, occurredAt, oneTime };
    try {
      const done = initial ? updateTransaction(initial.id, draft) : addTransaction(draft).done;
      done.catch(() => toast({ message: t('saveFailed'), tone: 'alert' }));
    } catch {
      return setError(t('saveFailed'));
    }
    if (!initial && snapshot) {
      try {
        setBubble(
          line(
            snapshot,
            kind === 'income'
              ? { type: 'income', amount: amount.minor }
              : { type: 'expense', amount: amount.minor, categoryId: category, oneTime, first: (input.data?.transactions.length ?? 0) === 0 },
          ),
        );
      } catch {
        /* bank not ready: keep the previous bubble */
      }
    }
    toast({ message: initial ? t('updated') : t('saved') });
    onDone();
  }

  if (cats.loading || input.loading) return <LoadingBlock label={tc('loading')} />;
  if (cats.error) return <ErrorState title={tc('loadError')} body={cats.error.message} />;
  if (!cats.data.length) return <EmptyState title={t('noCategories')} />;

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <div role="radiogroup" aria-label={t('kind')} className="grid grid-cols-2 gap-1 rounded-md bg-glass p-1">
        {(['expense', 'income'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={cn(
              'min-h-11 cursor-pointer rounded-sm font-bold transition-colors duration-200',
              kind === k ? 'bg-glass-strong text-ink shadow-e1' : 'text-ink-2 hover:text-ink',
            )}
          >
            {t(k)}
          </button>
        ))}
      </div>

      <div className="grid gap-3">
        <div className="relative">
          <label htmlFor="tx-amount" className="mb-1.5 block text-sm font-semibold text-ink-2">
            {t('amount')}
          </label>
          <input
            id="tx-amount"
            autoFocus
            inputMode="decimal"
            autoComplete="off"
            value={amount.text}
            onChange={(e) => amount.setText(e.target.value)}
            placeholder="0"
            aria-invalid={error === t('errors.amount') || undefined}
            aria-describedby="tx-amount-preview"
            className="tabular min-h-16 w-full rounded-md border border-line bg-abyss/60 px-4 pe-20 text-[length:var(--rw-font-size-money)] font-extrabold tracking-[-0.02em] text-ink placeholder:text-muted focus-visible:border-aqua"
          />
          <span className="pointer-events-none absolute end-4 bottom-5 font-bold text-muted">{fmt.currency}</span>
          <p id="tx-amount-preview" className="tabular mt-1 min-h-5 text-sm text-ink-2" aria-live="polite">
            {amount.minor ? fmt.money(amount.minor) : ''}
          </p>
        </div>
        <div className="sm:hidden">
          <Keypad onKey={onKey} decimal={decimal} backspaceLabel={t('backspace')} />
        </div>
      </div>

      {afford && (
        <div className="grid gap-1 rounded-md bg-glass px-4 py-3" aria-live="polite">
          <StateBadge tone={afford.ok ? 'safe' : afford.runOutAfter.status === 'runs-out' ? 'alert' : 'caution'}>
            {afford.ok ? t('impact.ok') : t('impact.over')}
          </StateBadge>
          <p className="text-[15px] text-ink-2">
            {afford.ok
              ? t('impact.left', { amount: fmt.money(afford.safeRemainingAfter) })
              : t('impact.shortfall', { amount: fmt.money(afford.shortfall) })}
            {afford.runOutAfter.status === 'runs-out' && <> {t('impact.runOut', { date: fmt.dayMonth(afford.runOutAfter.date) })}</>}
          </p>
        </div>
      )}

      <CategoryGrid categories={cats.data} value={category} onChange={setCategoryId} legend={t('category')} />

      <TextField label={t('note')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} placeholder={t('notePlaceholder')} />

      <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
        <TextField
          label={t('when')}
          type="datetime-local"
          value={when ?? toLocalInput(now)}
          onChange={(e) => setWhen(e.target.value)}
          hint={when ? undefined : t('whenNow')}
        />
        {kind === 'expense' && <Toggle label={t('oneTime')} hint={t('oneTimeHint')} checked={oneTime} onChange={setOneTime} />}
      </div>

      {error && (
        <p role="alert" className="rounded-sm bg-alert-tint px-3 py-2 text-sm">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full">
        {initial ? t('update') : t('save')}
      </Button>
    </form>
  );
}
