'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { localeMeta, type Locale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import { PlipView } from '@/three';
import { inkTokens } from './motion';

export function Arrow({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** Arrow that points "forward" in the reading direction. */
export function ForwardArrow() {
  const rtl = localeMeta[useLocale() as Locale].dir === 'rtl';
  return <Arrow flip={rtl} />;
}

// Scripts whose letters join or reorder: animating them one by one would break shaping, so they morph per word.
const WORD_MORPH = new Set(['arabic', 'devanagari', 'bengali', 'thai']);

/** Headline accent that morphs between phrases: the width glides, old letters blur away, new ones settle in. */
function MorphPhrase({ phrases, reduced }: { phrases: string[]; reduced: boolean }) {
  const locale = useLocale() as Locale;
  const [i, setI] = useState(0);
  const [prev, setPrev] = useState(-1);
  const [widths, setWidths] = useState<number[]>([]);
  const wrap = useRef<HTMLSpanElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const seg = useMemo(
    () => new Intl.Segmenter(locale, { granularity: WORD_MORPH.has(localeMeta[locale].font) ? 'word' : 'grapheme' }),
    [locale],
  );

  // pre-measure every phrase (again once the web fonts are in) so the width can glide between them
  useLayoutEffect(() => {
    const m = measure.current;
    if (!m) return;
    const read = () => setWidths(Array.from(m.children, (c) => c.getBoundingClientRect().width));
    read();
    document.fonts?.ready.then(read);
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, [phrases]);

  useEffect(() => {
    if (reduced || phrases.length < 2) return;
    let visible = true;
    const io = new IntersectionObserver((es) => (visible = es[0]?.isIntersecting ?? true));
    if (wrap.current) io.observe(wrap.current);
    const t = window.setInterval(() => {
      if (!visible || document.hidden) return;
      setI((c) => {
        setPrev(c);
        return (c + 1) % phrases.length;
      });
    }, 3400);
    return () => {
      window.clearInterval(t);
      io.disconnect();
    };
  }, [reduced, phrases.length]);

  const letters = (s: string, out: boolean) =>
    Array.from(seg.segment(s), (x, k) => (
      <span key={k} className="rw-ch" style={{ animationDelay: `${out ? k * 14 : 120 + k * 32}ms` }}>
        {x.segment}
      </span>
    ));

  return (
    <span className="rw-morph rw-serif" ref={wrap} style={widths[i] ? { width: widths[i] } : undefined} aria-hidden="true">
      <span className="rw-measure" ref={measure}>
        {phrases.map((p) => (
          <span key={p}>{p}</span>
        ))}
      </span>
      {prev >= 0 && prev !== i && (
        <span key={`o${prev}-${i}`} data-out="">
          {letters(phrases[prev], true)}
        </span>
      )}
      <span key={`i${i}`} data-in={prev >= 0 ? '' : undefined}>
        {prev >= 0 ? letters(phrases[i], false) : phrases[i]}
      </span>
    </span>
  );
}

export function Hero({ heroEnd, reduced }: { heroEnd: RefObject<HTMLDivElement | null>; reduced: boolean }) {
  const t = useTranslations('Landing.hero');
  const locale = useLocale();
  const phrases = useMemo(() => [t('p1'), t('p2'), t('p3'), t('p4')], [t]);
  const words = inkTokens(t('line2'), locale);

  return (
    // data-hero-camera: src/three/HeroCamera reads this box for the 3D settle + parallax (the scene is the backdrop)
    <section className="rw-hero" id="home" data-spy="home" data-formation="landing" data-flow="hero" data-hero-camera="">
      <div className="rw-hero-tint" aria-hidden="true" />
      <h1 className="rw-h1">
        <span className="rw-sr">{`${t('lead')} ${phrases[0]} ${t('line2')}`}</span>
        <span aria-hidden="true">
          <span className="rw-rise" style={{ animationDelay: '250ms' }}>
            {t('lead')}
          </span>{' '}
          <span className="rw-rise" style={{ animationDelay: '380ms' }}>
            <MorphPhrase phrases={phrases} reduced={reduced} />
          </span>
        </span>
        <span aria-hidden="true">
          {words.map((w, k) => {
            const [, word, space] = /^([\s\S]*?)(\s*)$/.exec(w) ?? ['', w, ''];
            return (
              <span key={k}>
                <span className="rw-rise" style={{ animationDelay: `${520 + k * 90}ms` }}>
                  {word}
                </span>
                {space}
              </span>
            );
          })}
        </span>
      </h1>
      <div className="rw-hero-plip">
        <PlipView size="md" />
      </div>
      <div className="rw-hero-foot">
        <p className="rw-rise" style={{ animationDelay: '900ms' }}>
          {t('sub')}
        </p>
        <Link className="rw-cta rw-rise" style={{ animationDelay: '1050ms' }} href="/sign-up">
          <span className="rw-cta-t">
            <span>{t('cta')}</span>
            <span aria-hidden="true">{t('ctaHover')}</span>
          </span>
          <span className="rw-cta-dot" aria-hidden="true">
            <ForwardArrow />
          </span>
        </Link>
      </div>
      <div ref={heroEnd} className="rw-hero-end" aria-hidden="true" />
    </section>
  );
}
