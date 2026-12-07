'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useRef, type CSSProperties } from 'react';
import { PLANS } from '@/config/plans';
import { locales } from '@/i18n/locales';
import { useInView } from './motion';

/** Rolling counter: every digit is a column that spins past 0–9 once and lands on its value (locale digits). */
export function Roll({ value, on, delay = 0 }: { value: string; on: boolean; delay?: number }) {
  const locale = useLocale();
  const digits = useMemo(() => {
    const nf = new Intl.NumberFormat(locale, { useGrouping: false });
    return Array.from({ length: 10 }, (_, d) => nf.format(d));
  }, [locale]);
  let k = 0;
  return (
    <span className="rw-roll">
      <span className="rw-sr">{value}</span>
      {Array.from(value, (ch, i) => {
        const d = digits.indexOf(ch);
        if (d < 0)
          return (
            <span key={i} aria-hidden="true">
              {ch}
            </span>
          );
        const at = k++;
        return (
          <span key={i} className="rw-col" aria-hidden="true">
            <span className="rw-strip" style={{ transform: `translateY(${on ? -(10 + d) : 0}em)`, transitionDelay: `${delay + at * 110}ms` }}>
              {[...digits, ...digits].map((c, j) => (
                <span key={j}>{c}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

// Only true product facts (PROMPT §18.9): languages and plans come from config; warning levels are the three
// states every warning uses (safe / caution / alert); one AI companion, Plip.
const FACTS = [
  { key: 'languages', value: locales.length },
  { key: 'plans', value: PLANS.length },
  { key: 'levels', value: 3 },
  { key: 'companion', value: 1 },
] as const;

export function FactsStrip() {
  const t = useTranslations('Landing.facts');
  const locale = useLocale();
  const ref = useRef<HTMLElement>(null);
  const on = useInView(ref);
  const nf = new Intl.NumberFormat(locale);
  return (
    <section className="rw-stats" ref={ref} aria-label={t('label')} data-spy="pricing" data-formation="closing" data-flow="facts">
      {FACTS.map((f, k) => (
        <div className="rw-stat" key={f.key} data-rv="" style={{ '--rd': `${k * 90}ms` } as CSSProperties}>
          <strong>
            <Roll value={nf.format(f.value)} on={on} delay={k * 140} />
          </strong>
          <span>{t(f.key, { count: f.value })}</span>
        </div>
      ))}
    </section>
  );
}
