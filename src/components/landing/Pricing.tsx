'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { DEFAULT_PLAN_CURRENCY, freeMonths, PLANS, type Interval } from '@/config/plans';
import { Link } from '@/i18n/navigation';

const INTERVALS: Interval[] = ['monthly', 'yearly'];
const POINTS = ['p1', 'p2', 'p3', 'p4'] as const;

/**
 * Landing pricing section (PROMPT §18.2 #6), styled like the rest of the page. Reads every number from
 * src/config/plans.ts; the full §16/§17 pricing page and billing are not built yet.
 */
export function Pricing() {
  const t = useTranslations('Landing.pricing');
  const locale = useLocale();
  const [interval, setPeriod] = useState<Interval>('monthly');
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const currency = DEFAULT_PLAN_CURRENCY;
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 });
  const perMonth = new Intl.NumberFormat(locale, { style: 'currency', currency }); // yearly ÷ 12 keeps its cents ($15.83)
  const months = freeMonths(PLANS[1], currency);

  const onKey = (e: KeyboardEvent) => {
    const k = INTERVALS.indexOf(interval);
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? k + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? k - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const i = (next + INTERVALS.length) % INTERVALS.length;
    setPeriod(INTERVALS[i]);
    radios.current[i]?.focus();
  };

  return (
    <section className="rw-pricing" id="pricing" data-spy="pricing" data-formation="pricing" data-flow="pricing">
      <span className="rw-pill" data-rv="">
        {t('pill')}
      </span>
      <h2 className="rw-h2" data-rv="" style={{ '--rd': '90ms' } as CSSProperties}>
        {t.rich('title', { em: (c) => <span className="rw-serif">{c}</span> })}
      </h2>
      <p className="rw-lede" data-rv="" style={{ '--rd': '140ms' } as CSSProperties}>
        {t('sub')}
      </p>
      <div className="rw-period" role="radiogroup" aria-label={t('period')} data-rv="" style={{ '--rd': '180ms' } as CSSProperties} onKeyDown={onKey}>
        <span className="rw-period-knob" data-at={interval} aria-hidden="true" />
        {INTERVALS.map((iv, i) => (
          <button
            key={iv}
            ref={(el) => {
              radios.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={interval === iv}
            tabIndex={interval === iv ? 0 : -1}
            onClick={() => setPeriod(iv)}
          >
            {t(iv)}
            {iv === 'yearly' && months > 0 && <span className="rw-period-tag">{t('monthsFree', { count: months })}</span>}
          </button>
        ))}
      </div>
      <div className="rw-plans">
        {PLANS.map((plan, k) => {
          const price = plan.prices[currency][interval];
          const name = t(`plans.${plan.id}.name`);
          const cta = t(`plans.${plan.id}.cta`);
          // unlimited (null) limits are never referenced by the copy; 0 only satisfies the ICU argument type
          const args = Object.fromEntries(Object.entries(plan.limits).map(([key, v]) => [key, v ?? 0]));
          const prevName = k > 0 ? t(`plans.${PLANS[k - 1].id}.name`) : '';
          const href = plan.id === 'free' ? '/sign-up' : { pathname: '/sign-up', query: { plan: plan.id, interval } };
          return (
            <article
              key={plan.id}
              className="rw-plan-card"
              data-badge={plan.badge}
              data-rv=""
              style={{ '--rd': `${220 + k * 90}ms` } as CSSProperties}
              aria-labelledby={`rw-plan-${plan.id}`}
            >
              <header>
                <h3 id={`rw-plan-${plan.id}`}>{name}</h3>
                {plan.badge && <span className="rw-plan-badge">{t(plan.badge)}</span>}
              </header>
              <p className="rw-plan-desc">{t(`plans.${plan.id}.desc`)}</p>
              <p className="rw-price">
                <strong>{money.format(price)}</strong>
                <span>{t(interval === 'monthly' ? 'perMonth' : 'perYear')}</span>
              </p>
              <p className="rw-price-sub">
                {interval === 'yearly' && price > 0 ? t('billedYearly', { price: perMonth.format(price / 12) }) : ' '}
              </p>
              <p className="rw-plan-lead">{k > 0 ? t('everythingIn', { plan: prevName }) : t('includes')}</p>
              <ul>
                {POINTS.map((p) => (
                  <li key={p}>
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {t(`plans.${plan.id}.${p}`, args)}
                  </li>
                ))}
              </ul>
              <Link className="rw-plan-cta" href={href} aria-label={t('ctaLabel', { cta, plan: name })}>
                {cta}
              </Link>
            </article>
          );
        })}
      </div>
      <p className="rw-pricing-note" data-rv="">
        {t('note', { currency })}
      </p>
    </section>
  );
}
