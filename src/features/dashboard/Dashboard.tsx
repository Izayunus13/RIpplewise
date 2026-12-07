'use client';
import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CalendarClock, ChevronRight, Gauge, ReceiptText, Target, Wallet } from 'lucide-react';
import type { Snapshot } from '@/engine';
import { useCategories, useGoals, useSnapshot, useTransactions } from '@/lib/data';
import { Link } from '@/i18n/navigation';
import { BudgetBar, buttonClass, Card, CardTitle, EmptyState, ErrorState, GoalRing, LoadingBlock, RippleMeter, StateBadge, toneFor } from '@/ui';
import { CategoryIcon, useCategoryLabel, useFmt, type Fmt } from '@/features/common';
import { PlipCard } from '@/features/plip';
import { TransactionRow } from '@/features/transactions';

/** Clock that ticks on the minute boundary (not 60 s after mount). */
function useMinuteClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      id = setTimeout(tick, 60_000 - (Date.now() % 60_000));
    };
    id = setTimeout(tick, 60_000 - (Date.now() % 60_000));
    return () => clearTimeout(id);
  }, []);
  return now;
}

const SeeAll = ({ href, label }: { href: string; label: string }) => (
  <Link href={href} className="inline-flex min-h-11 items-center gap-1 rounded-sm px-2 text-sm font-semibold text-aqua hover:bg-glass">
    {label}
    <ChevronRight className="size-4 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
  </Link>
);

function RunOutCard({ s, fmt }: { s: Snapshot; fmt: Fmt }) {
  const t = useTranslations('Dashboard.runOut');
  const r = s.runOut;
  return (
    <Card as="section" aria-labelledby="runout-h">
      <CardTitle icon={<CalendarClock strokeWidth={1.75} />}>
        <span id="runout-h">{t('title')}</span>
      </CardTitle>
      {r.status === 'insufficient-data' ? (
        <>
          <p className="text-xl font-bold">{t('noData')}</p>
          <p className="mt-1 text-ink-2">{t('noDataBody', { days: r.daysOfData })}</p>
        </>
      ) : r.status === 'lasts' ? (
        <>
          <StateBadge tone="safe">{t('onTrack')}</StateBadge>
          <p className="mt-2 text-xl font-bold">{t('lasts', { date: fmt.dayMonth(s.cycle.end) })}</p>
        </>
      ) : (
        <>
          <StateBadge tone={r.daysLeft < 3 ? 'alert' : 'caution'}>{t('warning')}</StateBadge>
          <p className="tabular mt-2 text-[length:var(--rw-font-size-2xl)] font-extrabold">{fmt.dayMonth(r.date)}</p>
          <p className="mt-1 text-ink-2">
            {t('range', { range: fmt.range(r.earliest, r.latest) })} · {fmt.relativeDays(r.daysLeft)}
          </p>
        </>
      )}
    </Card>
  );
}

export function Dashboard() {
  const t = useTranslations('Dashboard');
  const tc = useTranslations('Common');
  const fmt = useFmt();
  const now = useMinuteClock();
  const snap = useSnapshot();
  const s = snap.data;
  const goals = useGoals();
  const cats = useCategories();
  const recent = useTransactions({ from: s?.cycle.start });
  const label = useCategoryLabel();
  const catById = useMemo(() => new Map((cats.data ?? []).map((c) => [c.id, c])), [cats.data]);

  const header = (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-2">
      <div>
        <p className="text-sm font-semibold text-ink-2">
          <time dateTime={new Date(now).toISOString()}>
            {fmt.date(now)} · {fmt.time(now)}
          </time>
        </p>
        <h1 className="text-2xl font-extrabold tracking-[-0.02em] lg:text-3xl">{t('title')}</h1>
      </div>
    </header>
  );

  if (snap.loading) return <>{header}<LoadingBlock label={tc('loading')} rows={4} /></>;
  if (snap.error || !s) return <>{header}<ErrorState title={tc('loadError')} body={snap.error?.message ?? t('notReady')} /></>;

  const spentRatio = s.income > 0 ? (s.spent + s.saved) / s.income : s.spent > 0 ? 1 : 0;
  const budgeted = s.categories.filter((c) => c.budget !== undefined).sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0));
  const plans = new Map(s.goals.map((p) => [p.goalId, p]));

  return (
    <>
      {header}
      <div className="stagger grid gap-4 lg:grid-cols-12">
        {/* Plip hero */}
        <Card as="section" aria-label={t('plip')} className="[backdrop-filter:none]! lg:col-span-5 lg:row-span-2">
          <PlipCard snapshot={s} className="max-sm:flex-col max-sm:text-center lg:flex-col lg:text-center" />
        </Card>

        {/* Safe to spend + balance */}
        <Card as="section" aria-labelledby="safe-h" className="lg:col-span-7">
          <CardTitle icon={<Wallet strokeWidth={1.75} />}>
            <span id="safe-h">{t('safe.title')}</span>
          </CardTitle>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <div>
              <p className="tabular text-[length:var(--rw-font-size-money)] leading-none font-extrabold tracking-[-0.03em]">{fmt.money(s.safeRemainingToday)}</p>
              <p className="mt-2 text-ink-2">
                {t('safe.ofToday', { amount: fmt.money(s.safeToday), spent: fmt.money(s.spentToday) })}
              </p>
            </div>
            <StateBadge tone={s.safeRemainingToday === 0 ? 'alert' : s.spentToday > s.safeToday * 0.8 ? 'caution' : 'safe'}>
              {s.safeRemainingToday === 0 ? t('safe.none') : t('safe.ok')}
            </StateBadge>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 @md:grid-cols-3">
            <div>
              <dt className="text-sm text-muted">{t('balance')}</dt>
              <dd className={`tabular text-lg font-bold ${s.balance < 0 ? 'text-alert' : ''}`}>{fmt.money(s.balance)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">{t('spentCycle')}</dt>
              <dd className="tabular text-lg font-bold">{fmt.money(s.spent)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">{t('payDay')}</dt>
              <dd className="tabular text-lg font-bold">{fmt.relativeDays(Math.ceil(s.cycle.remainingDays))}</dd>
            </div>
          </dl>
        </Card>

        <div className="grid gap-4 md:grid-cols-2 lg:col-span-7">
          <RunOutCard s={s} fmt={fmt} />
          <Card as="section" aria-labelledby="ripple-h" className="flex items-center gap-4">
            <RippleMeter ratio={spentRatio} label={t('ripple.label')} valueText={fmt.percent(spentRatio)} size={120} />
            <div className="min-w-0">
              <h2 id="ripple-h" className="text-sm font-semibold text-ink-2">
                {t('ripple.title')}
              </h2>
              <p className="mt-1 text-[15px]">{t('ripple.body', { spent: fmt.money(s.spent + s.saved), income: fmt.money(s.income) })}</p>
              <div className="mt-2">
                <StateBadge tone={toneFor(spentRatio)}>{t(`ripple.${toneFor(spentRatio)}`)}</StateBadge>
              </div>
            </div>
          </Card>
        </div>

        {/* Budgets */}
        <Card as="section" aria-labelledby="budgets-h" className="lg:col-span-6">
          <CardTitle icon={<Gauge strokeWidth={1.75} />} action={<SeeAll href="/budgets" label={t('seeAll')} />}>
            <span id="budgets-h">{t('budgets.title')}</span>
          </CardTitle>
          {budgeted.length ? (
            <ul className="grid gap-3">
              {budgeted.slice(0, 4).map((c) => {
                const cat = catById.get(c.categoryId);
                const ratio = c.ratio ?? 0;
                return (
                  <li key={c.categoryId} className="flex items-center gap-3">
                    <CategoryIcon category={cat} className="size-9" />
                    <div className="min-w-0 flex-1">
                      <p className="mb-1 flex justify-between gap-2 text-[15px]">
                        <span className="truncate font-semibold">{label(cat)}</span>
                        <span className="tabular shrink-0 text-ink-2">
                          {fmt.money(c.spent)} / {fmt.money(c.budget ?? 0)}
                        </span>
                      </p>
                      <BudgetBar ratio={ratio} label={t('budgets.bar', { category: label(cat), percent: fmt.percent(ratio) })} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title={t('budgets.empty')} action={<Link href="/budgets" className={buttonClass('secondary')}>{t('budgets.set')}</Link>} />
          )}
        </Card>

        {/* Goals */}
        <Card as="section" aria-labelledby="goals-h" className="lg:col-span-6">
          <CardTitle icon={<Target strokeWidth={1.75} />} action={<SeeAll href="/goals" label={t('seeAll')} />}>
            <span id="goals-h">{t('goals.title')}</span>
          </CardTitle>
          {goals.data?.length ? (
            <ul className="grid gap-2">
              {goals.data.slice(0, 3).map((g) => {
                const p = plans.get(g.id);
                return (
                  <li key={g.id}>
                    <Link href={`/goals/${g.id}`} className="flex min-h-14 items-center gap-3 rounded-md p-1 hover:bg-glass">
                      <GoalRing progress={p?.progress ?? g.saved / g.target} label={t('goals.ring', { name: g.name, percent: fmt.percent(p?.progress ?? g.saved / g.target) })} size={52} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{g.name}</span>
                        <span className="tabular block text-sm text-ink-2">
                          {fmt.money(g.saved)} / {fmt.money(g.target)}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title={t('goals.empty')} action={<Link href="/goals" className={buttonClass('secondary')}>{t('goals.create')}</Link>} />
          )}
        </Card>

        {/* Recent */}
        <Card as="section" aria-labelledby="recent-h" className="lg:col-span-12">
          <CardTitle icon={<ReceiptText strokeWidth={1.75} />} action={<SeeAll href="/transactions" label={t('seeAll')} />}>
            <span id="recent-h">{t('recent.title')}</span>
          </CardTitle>
          {recent.data?.length ? (
            <ul className="grid gap-1 md:grid-cols-2">
              {recent.data.slice(0, 6).map((x) => (
                <li key={x.id}>
                  <TransactionRow tx={x} category={catById.get(x.categoryId)} fmt={fmt} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={t('recent.empty')} body={t('recent.emptyBody')} action={<Link href="/add" className={buttonClass('primary')}>{t('recent.add')}</Link>} />
          )}
        </Card>
      </div>
    </>
  );
}
