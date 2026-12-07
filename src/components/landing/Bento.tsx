'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, type CSSProperties } from 'react';
import { locales } from '@/i18n/locales';
import { useRouter } from '@/i18n/navigation';
import { PlipView } from '@/three';
import { Roll } from './FactsStrip';
import { useInView } from './motion';

// Example data only (labelled "Example data" on the tile): share of an example month's budget and dots per row.
const EXAMPLE_USED = 0.62;
const EXAMPLE_ROWS = [
  { key: 'food', value: 0.48, dots: 13 },
  { key: 'transport', value: 0.32, dots: 9 },
  { key: 'fun', value: 0.2, dots: 6 },
] as const;

export function Bento({ onGo }: { onGo: (id: string) => void }) {
  const t = useTranslations('Landing.bento');
  const locale = useLocale();
  const router = useRouter();
  const ref = useRef<HTMLElement>(null);
  const on = useInView(ref);
  const [withRw, setWithRw] = useState(true);
  const [moving, setMoving] = useState(false);
  const [plip, setPlip] = useState(false);
  const pct = new Intl.NumberFormat(locale, { style: 'percent' });

  const flip = () => {
    setMoving(true);
    setWithRw((v) => !v);
    window.setTimeout(() => setMoving(false), 260);
  };
  const shift: CSSProperties = { transform: withRw ? 'none' : 'translateY(-100%)' };

  return (
    <section className="rw-bento" ref={ref} aria-label={t('label')} data-spy="how" data-formation="bento" data-flow="bento">
      <div className="rw-tile rw-darkc" data-rv="">
        <div className="rw-darkc-top">
          <svg viewBox="0 0 30 30" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <circle cx="15" cy="15" r="2.4" />
            <circle cx="15" cy="15" r="7" opacity=".7" />
            <circle cx="15" cy="15" r="12" opacity=".4" strokeDasharray="2.6 2.6" />
          </svg>
          <span className="rw-switch">
            <span className="rw-switch-l" aria-hidden="true">
              <span style={shift}>{t('with')}</span>
              <span style={shift}>{t('without')}</span>
            </span>
            <button
              type="button"
              className="rw-track"
              role="switch"
              aria-checked={withRw}
              aria-label={t('switch')}
              data-moving={moving ? '' : undefined}
              onClick={flip}
            >
              <span className="rw-knob" />
            </button>
          </span>
        </div>
        <div className="rw-darkc-copy">
          <p data-off={withRw ? undefined : ''} aria-hidden={!withRw}>
            {t.rich('withCopy', { b: (c) => <b>{c}</b> })}
          </p>
          <p data-off={withRw ? '' : undefined} aria-hidden={withRw}>
            {t.rich('withoutCopy', { b: (c) => <b>{c}</b> })}
          </p>
        </div>
        <a
          className="rw-tailor"
          href={withRw ? `/${locale}/sign-up` : '#features'}
          onClick={(e) => {
            e.preventDefault();
            if (withRw) router.push('/sign-up');
            else onGo('features');
          }}
        >
          <span className="rw-tailor-t">
            <span style={shift} aria-hidden={!withRw}>
              {t('withCta')}
            </span>
            <span style={shift} aria-hidden={withRw}>
              {t('withoutCta')}
            </span>
          </span>
        </a>
      </div>

      <div className="rw-tile rw-photo" data-rv="" style={{ '--rd': '110ms' } as CSSProperties}>
        <PlipView size="lg" className="rw-photo-plip" />
        <div className="rw-mfy" data-open={plip ? '' : undefined} onMouseLeave={() => setPlip(false)}>
          <button type="button" className="rw-mfy-h" aria-expanded={plip} aria-controls="rw-mfy-b" onClick={() => setPlip((v) => !v)}>
            {t('plip')}
            <span className="rw-mfy-plus" aria-hidden="true" />
          </button>
          <dl className="rw-mfy-b" id="rw-mfy-b" inert={!plip}>
            {(['speaks', 'knows', 'never', 'privacy'] as const).map((k) => (
              <div key={k}>
                <dt>{t(k)}</dt>
                <dd>{t(`${k}V`, { count: locales.length })}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="rw-tile rw-statc" data-rv="" style={{ '--rd': '220ms' } as CSSProperties}>
        <span className="rw-example">{t('example')}</span>
        <div className="rw-big">
          <Roll value={pct.format(EXAMPLE_USED)} on={on} delay={300} />
        </div>
        <h4>{t('used')}</h4>
        <p>{t('explain')}</p>
        <div className="rw-bars">
          {EXAMPLE_ROWS.map((b, r) => (
            <div className="rw-bar" key={b.key}>
              <span>{t(b.key)}</span>
              <span className="rw-dots" data-on={on ? '' : undefined} aria-hidden="true">
                {Array.from({ length: b.dots }, (_, k) => (
                  <i key={k} style={{ transitionDelay: `${450 + r * 160 + k * 45}ms` }} />
                ))}
              </span>
              <span>
                <Roll value={pct.format(b.value)} on={on} delay={500 + r * 160} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
