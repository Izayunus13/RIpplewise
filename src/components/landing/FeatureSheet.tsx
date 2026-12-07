'use client';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { FEATURE_META, FEATURE_STEPS, LANDING_FEATURES } from '@/config/landing-features';
import { Link } from '@/i18n/navigation';
import { FeatureArt, featureArgs } from './FeatureCoverflow';

export type SheetRect = { left: number; top: number; width: number; height: number };
type Stage = 'from' | 'open' | 'closing';

/** The detail sheet: it starts exactly over the card it came from and grows into place (and shrinks back on close). */
export function FeatureSheet({
  index,
  from,
  reduced,
  getRect,
  onClosed,
}: {
  index: number;
  from: SheetRect;
  reduced: boolean;
  getRect: () => SheetRect | null;
  onClosed: () => void;
}) {
  const t = useTranslations('Landing.features');
  const feature = LANDING_FEATURES[index];
  const total = LANDING_FEATURES.length;
  const args = featureArgs(feature.id);
  const item = (k: string) => t(`items.${feature.id}.${k}`, args);
  const [st, setSt] = useState<Stage>('from');
  const [rect, setRect] = useState(from);
  const [vp, setVp] = useState({ w: 1440, h: 900 });
  const closeBtn = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const fit = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    fit();
    window.addEventListener('resize', fit);
    let r2 = 0;
    const r1 = requestAnimationFrame(() => (r2 = requestAnimationFrame(() => setSt('open'))));
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
      window.removeEventListener('resize', fit);
    };
  }, []);

  const close = useCallback(() => {
    const r = getRect();
    if (r) setRect(r);
    setSt('closing');
    window.setTimeout(onClosed, reduced ? 10 : 680);
  }, [getRect, onClosed, reduced]);

  useEffect(() => {
    if (st === 'open') closeBtn.current?.focus({ preventScroll: true });
  }, [st]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', key);
    const html = document.documentElement;
    const was = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', key);
      html.style.overflow = was;
    };
  }, [close]);

  const small = vp.w < 860;
  const W = small ? vp.w - 20 : Math.min(1010, vp.w - 40);
  const H = small ? vp.h - 20 : Math.min(640, vp.h - 48);
  const box: CSSProperties =
    st === 'open' ? { left: (vp.w - W) / 2, top: (vp.h - H) / 2, width: W, height: H, borderRadius: 30 } : { ...rect, borderRadius: 26 };
  const label = t.markup(`items.${feature.id}.title`, { ...args, em: (c) => c });
  const pad = (v: number) => String(v).padStart(2, '0');

  return (
    <>
      <div className="rw-veil" data-st={st} onClick={close} aria-hidden="true" />
      <div className="rw-sheet" data-st={st} style={box} role="dialog" aria-modal="true" aria-label={label}>
        <div className="rw-sheet-media">
          <FeatureArt feature={feature} />
          <div className="rw-sheet-cap" aria-hidden="true">
            <h3>{label}</h3>
            <span className="rw-plan">{t(`badge.${feature.badge}`)}</span>
          </div>
        </div>
        <button type="button" className="rw-x" ref={closeBtn} onClick={close} aria-label={t('sheet.close')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
        <div className="rw-sheet-body">
          <span className="rw-pill">{t('sheet.pill', { n: pad(index + 1), total: pad(total) })}</span>
          <h2>{t.rich(`items.${feature.id}.title`, { ...args, em: (c) => <span className="rw-serif">{c}</span> })}</h2>
          <p>{item('body')}</p>
          <dl className="rw-meta">
            {FEATURE_META.map((k) => (
              <div key={k}>
                <dt>{t(`sheet.${k}`)}</dt>
                <dd>{item(`meta.${k}`)}</dd>
              </div>
            ))}
          </dl>
          <h3 className="rw-steps-h">{t('sheet.how')}</h3>
          <ol className="rw-steps">
            {FEATURE_STEPS.map((k, n) => (
              <li key={k}>
                <span aria-hidden="true">{pad(n + 1)}</span>
                {item(`steps.${k}`)}
              </li>
            ))}
          </ol>
          {feature.demo && (
            <figure className="rw-demo">
              <figcaption>{t('sheet.example')}</figcaption>
              <p data-who="you">
                <span className="rw-sr">{t('sheet.you')}: </span>
                {item('demo.q')}
              </p>
              <p data-who="plip">
                {/* eslint-disable-next-line @next/next/no-img-element -- tiny static Plip avatar */}
                <img src="/brand/plip/calm.webp" alt="" width={28} height={28} />
                <span className="rw-sr">{t('sheet.plip')}: </span>
                {item('demo.a')}
              </p>
            </figure>
          )}
          <div className="rw-sheet-act">
            <Link className="rw-book" href="/sign-up">
              {t('sheet.cta')}
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
