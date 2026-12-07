'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef } from 'react';
import { inkTokens } from './motion';

/** The philosophy line inks in word by word as it scrolls up the viewport. */
export function Philosophy({ reduced }: { reduced: boolean }) {
  const t = useTranslations('Landing.philosophy');
  const locale = useLocale();
  const text = t('text');
  const words = useMemo(() => inkTokens(text, locale), [text, locale]);
  const para = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const p = para.current;
    if (!p) return;
    const spans = Array.from(p.querySelectorAll<HTMLElement>('.rw-word'));
    let raf = 0;
    const frame = () => {
      raf = 0;
      const vh = window.innerHeight;
      const r = p.getBoundingClientRect();
      const progress = reduced ? 1 : Math.min(1, Math.max(0, (vh * 0.92 - r.top) / (vh * 0.5)));
      const lit = progress * spans.length;
      spans.forEach((w, k) => (w.style.opacity = String(0.18 + 0.82 * Math.min(1, Math.max(0, lit - k)))));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    frame();
    document.addEventListener('scroll', on, { passive: true, capture: true });
    window.addEventListener('resize', on);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('scroll', on, { capture: true });
      window.removeEventListener('resize', on);
    };
  }, [reduced, words]);

  return (
    <section className="rw-about" id="how" data-spy="how" data-formation="story" data-flow="philosophy">
      <span className="rw-pill" data-rv="">
        {t('pill')}
      </span>
      <p ref={para}>
        <span className="rw-sr">{text}</span>
        <span aria-hidden="true">
          {words.map((w, k) => (
            <span key={k} className="rw-word">
              {w}
            </span>
          ))}
        </span>
      </p>
    </section>
  );
}
