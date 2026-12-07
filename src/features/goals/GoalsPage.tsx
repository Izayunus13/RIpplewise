'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { PiggyBank, Plus } from 'lucide-react';
import { useGoals, useSnapshot } from '@/lib/data';
import { Link, useRouter } from '@/i18n/navigation';
import { Button, Card, EmptyState, ErrorState, GoalRing, LoadingBlock, PageHeader, Sheet, StateBadge } from '@/ui';
import { useFmt } from '@/features/common';
import { GOAL_ICONS, GoalForm } from './GoalForm';
import { feasibilityTone } from './feasibility';

export function GoalsPage() {
  const t = useTranslations('Goals');
  const tc = useTranslations('Common');
  const fmt = useFmt();
  const router = useRouter();
  const goals = useGoals();
  const plans = new Map((useSnapshot().data?.goals ?? []).map((p) => [p.goalId, p]));
  const [creating, setCreating] = useState(false);

  const add = (
    <Button onClick={() => setCreating(true)}>
      <Plus className="size-5" strokeWidth={2} aria-hidden />
      {t('new')}
    </Button>
  );

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} action={add} />
      {goals.loading ? (
        <LoadingBlock label={tc('loading')} />
      ) : goals.error ? (
        <ErrorState title={tc('loadError')} body={goals.error.message} />
      ) : !goals.data?.length ? (
        <Card>
          <EmptyState icon={<PiggyBank strokeWidth={1.75} />} title={t('empty')} body={t('emptyBody')} action={add} />
        </Card>
      ) : (
        <ul className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {goals.data.map((g) => {
            const p = plans.get(g.id);
            const progress = p?.progress ?? Math.min(1, g.saved / g.target);
            const Icon = GOAL_ICONS[g.icon] ?? PiggyBank;
            return (
              <li key={g.id}>
                <Link href={`/goals/${g.id}`} className="glass flex h-full items-center gap-4 rounded-lg p-5 transition-[box-shadow,transform] duration-200 hover:shadow-e3 active:scale-[0.99]">
                  <GoalRing progress={progress} size={72} label={t('ring', { name: g.name, percent: fmt.percent(progress) })} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-bold">
                      <Icon className="size-4 shrink-0 text-violet" strokeWidth={1.75} aria-hidden />
                      <span className="truncate">{g.name}</span>
                    </span>
                    <span className="tabular mt-0.5 block text-sm text-ink-2">
                      {fmt.money(g.saved)} / {fmt.money(g.target)}
                    </span>
                    {p && (
                      <span className="mt-2 block">
                        <StateBadge tone={feasibilityTone(p.feasibility)}>{t(`feasibility.${p.feasibility}`)}</StateBadge>
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Sheet open={creating} onClose={() => setCreating(false)} title={t('new')} closeLabel={tc('close')}>
        {creating && <GoalForm onDone={(id) => (setCreating(false), router.push(`/goals/${id}`))} />}
      </Sheet>
    </>
  );
}
