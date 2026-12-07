'use client';
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft, Check, Flag, Pencil, PiggyBank, Trash2 } from 'lucide-react';
import { addContribution, deleteGoal, MILESTONES, useContributions, useGoal, useSnapshot } from '@/lib/data';
import { Link, useRouter } from '@/i18n/navigation';
import { useScene } from '@/three';
import { Button, Card, CardTitle, cn, EmptyState, ErrorState, GoalRing, IconButton, LoadingBlock, PageHeader, Sheet, StateBadge, useToast } from '@/ui';
import { AmountField, useAmount, useFmt } from '@/features/common';
import { usePlipLine } from '@/features/plip';
import { GoalForm } from './GoalForm';
import { feasibilityTone } from './feasibility';

export function GoalDetail({ id }: { id: string }) {
  const t = useTranslations('Goals');
  const tc = useTranslations('Common');
  const fmt = useFmt();
  const router = useRouter();
  const toast = useToast();
  const goal = useGoal(id);
  const contributions = useContributions(id);
  const snapshot = useSnapshot().data;
  const plan = snapshot?.goals.find((p) => p.goalId === id);
  const { celebrate, setBubble } = useScene();
  const line = usePlipLine();
  const amount = useAmount();
  const [amountError, setAmountError] = useState<string>();
  const [sheet, setSheet] = useState<'edit' | 'delete' | null>(null);

  if (goal.loading) return <LoadingBlock label={tc('loading')} />;
  if (goal.error) return <ErrorState title={tc('loadError')} body={goal.error.message} />;
  if (!goal.data)
    return (
      <Card>
        <EmptyState title={t('notFound')} action={<Link href="/goals" className="font-bold text-aqua">{t('back')}</Link>} />
      </Card>
    );

  const g = goal.data;
  const progress = plan?.progress ?? Math.min(1, g.saved / g.target);

  function contribute(e: FormEvent) {
    e.preventDefault();
    if (!amount.minor || amount.minor <= 0) return setAmountError(t('errors.amount'));
    setAmountError(undefined);
    try {
      const { milestones, done } = addContribution(g, amount.minor);
      done.catch(() => toast({ message: t('saveFailed'), tone: 'alert' }));
      const top = milestones.at(-1);
      if (top) {
        celebrate();
        toast({ message: t('milestoneToast', { percent: top }) });
      } else toast({ message: t('contributed', { amount: fmt.money(amount.minor) }) });
      if (snapshot) {
        try {
          setBubble(line(snapshot, { type: 'contribution', goalId: g.id, amount: amount.minor }));
        } catch {
          /* keep previous bubble */
        }
      }
      amount.setText('');
    } catch {
      setAmountError(t('saveFailed'));
    }
  }

  async function remove() {
    setSheet(null);
    try {
      await deleteGoal(g.id);
      toast({ message: t('deleted') });
      router.replace('/goals');
    } catch {
      toast({ message: t('deleteFailed'), tone: 'alert' });
    }
  }

  return (
    <>
      <Link href="/goals" className="mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft className="size-4 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
        {t('back')}
      </Link>
      <PageHeader
        title={g.name}
        action={
          <div className="flex gap-1">
            <IconButton label={t('edit')} onClick={() => setSheet('edit')}>
              <Pencil className="size-5" strokeWidth={1.75} />
            </IconButton>
            <IconButton label={t('delete')} onClick={() => setSheet('delete')}>
              <Trash2 className="size-5" strokeWidth={1.75} />
            </IconButton>
          </div>
        }
      />

      <div className="stagger grid gap-4 lg:grid-cols-12">
        <Card as="section" aria-label={t('progress')} className="flex flex-wrap items-center gap-6 lg:col-span-7">
          <GoalRing progress={progress} size={128} label={t('ring', { name: g.name, percent: fmt.percent(progress) })} />
          <div className="min-w-0 flex-1">
            <p className="tabular text-[length:var(--rw-font-size-2xl)] font-extrabold">{fmt.money(g.saved)}</p>
            <p className="text-ink-2">{t('ofTarget', { target: fmt.money(g.target) })}</p>
            {plan && plan.remaining > 0 && <p className="tabular mt-1 text-ink-2">{t('remaining', { amount: fmt.money(plan.remaining) })}</p>}
            {g.deadline && <p className="mt-1 text-ink-2">{t('by', { date: fmt.date(g.deadline) })}</p>}
          </div>
          <ol className="flex w-full gap-2" aria-label={t('milestones')}>
            {MILESTONES.map((m) => {
              const hit = g.milestonesHit.includes(m);
              return (
                <li key={m} className={cn('flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-1.5 text-sm font-bold', hit ? 'bg-violet/20 text-violet' : 'bg-glass text-muted')}>
                  {hit ? <Check className="size-4" strokeWidth={2.25} aria-hidden /> : <Flag className="size-3.5" strokeWidth={1.75} aria-hidden />}
                  <span className="tabular">{m}%</span>
                  <span className="sr-only">{hit ? t('milestoneHit') : t('milestoneOpen')}</span>
                </li>
              );
            })}
          </ol>
        </Card>

        <Card as="section" aria-labelledby="plan-h" className="lg:col-span-5">
          <CardTitle>
            <span id="plan-h">{t('plan')}</span>
          </CardTitle>
          {!plan ? (
            <p className="text-ink-2">{t('planUnavailable')}</p>
          ) : (
            <>
              <StateBadge tone={feasibilityTone(plan.feasibility)}>{t(`feasibility.${plan.feasibility}`)}</StateBadge>
              {plan.feasibility !== 'done' && (
                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  {(['perDay', 'perWeek', 'perMonth'] as const).map((k) => (
                    <div key={k} className="rounded-md bg-glass px-2 py-3">
                      <dt className="text-xs text-muted">{t(k)}</dt>
                      <dd className="tabular font-bold">{fmt.money(plan[k])}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {plan.projectedDate && <p className="mt-3 text-[15px] text-ink-2">{t('projected', { date: fmt.date(plan.projectedDate) })}</p>}
              {plan.suggestion?.deadline && <p className="mt-2 text-[15px]">{t('suggestDeadline', { date: fmt.date(plan.suggestion.deadline) })}</p>}
              {plan.suggestion?.perDay && <p className="mt-2 text-[15px]">{t('suggestPerDay', { amount: fmt.money(plan.suggestion.perDay) })}</p>}
            </>
          )}
        </Card>

        <Card as="section" aria-labelledby="contrib-h" className="lg:col-span-5">
          <CardTitle icon={<PiggyBank strokeWidth={1.75} />}>
            <span id="contrib-h">{t('addContribution')}</span>
          </CardTitle>
          <form onSubmit={contribute} noValidate className="grid gap-3">
            <AmountField label={t('amount')} amount={amount} error={amountError} />
            <Button type="submit" disabled={!!g.completedAt}>
              {t('addContributionCta')}
            </Button>
          </form>
        </Card>

        <Card as="section" aria-labelledby="log-h" className="lg:col-span-7">
          <CardTitle>
            <span id="log-h">{t('log')}</span>
          </CardTitle>
          {contributions.loading ? (
            <LoadingBlock label={tc('loading')} rows={2} />
          ) : contributions.error ? (
            <ErrorState title={tc('loadError')} />
          ) : !contributions.data?.length ? (
            <p className="text-ink-2">{t('logEmpty')}</p>
          ) : (
            <ul className="divide-y divide-line">
              {contributions.data.map((c) => (
                <li key={c.id} className="flex min-h-12 items-center justify-between gap-3 py-2">
                  <span className="text-[15px] text-ink-2">
                    {fmt.date(c.at)} · {t(`source.${c.source}`)}
                  </span>
                  <span className="tabular font-bold text-violet">+{fmt.money(c.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Sheet open={sheet === 'edit'} onClose={() => setSheet(null)} title={t('edit')} closeLabel={tc('close')}>
        {sheet === 'edit' && <GoalForm initial={g} onDone={() => setSheet(null)} />}
      </Sheet>
      <Sheet open={sheet === 'delete'} onClose={() => setSheet(null)} title={t('deleteTitle', { name: g.name })} closeLabel={tc('close')}>
        <p className="mb-5 text-ink-2">{t('deleteBody')}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setSheet(null)}>
            {tc('cancel')}
          </Button>
          <Button variant="danger" onClick={remove}>
            {t('delete')}
          </Button>
        </div>
      </Sheet>
    </>
  );
}
