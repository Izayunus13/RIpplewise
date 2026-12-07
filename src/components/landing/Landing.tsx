'use client';
// Public landing page (PROMPT §18). Layout, interactions and motion timing follow an MIT-licensed template
// (credit: CREDITS.md + footer); all content, assets and styling are Ripplewise's own.
import { Inter_Tight, Playfair_Display } from 'next/font/google';
import { useLocale } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { localeMeta, type Locale } from '@/i18n/locales';
import { useRouter } from '@/i18n/navigation';
import { LANDING_FEATURES } from '@/config/landing-features';
import { useAuthUser } from '@/lib/data';
import { useScene, type FormationName } from '@/three';
import { Bento } from './Bento';
import { FactsStrip } from './FactsStrip';
import { FeatureCoverflow, type CoverflowHandle } from './FeatureCoverflow';
import { FeatureSheet, type SheetRect } from './FeatureSheet';
import { Footer } from './Footer';
import { Hero } from './Hero';
import { Nav } from './Nav';
import { Philosophy } from './Philosophy';
import { Pricing } from './Pricing';
import { useReducedMotion } from './motion';
import './landing.css';

// next/font needs literal options in every call. Playfair italic only carries the accent words.
const sans = Inter_Tight({ subsets: ['latin', 'latin-ext', 'cyrillic', 'vietnamese'], variable: '--font-rw-sans', display: 'swap' });
const serif = Playfair_Display({
  subsets: ['latin', 'latin-ext', 'cyrillic', 'vietnamese'],
  style: 'italic',
  weight: '600',
  variable: '--font-rw-serif',
  display: 'swap',
});

const rectOf = (el: Element | null): SheetRect | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

export function Landing() {
  const locale = useLocale() as Locale;
  const meta = localeMeta[locale];
  const reduced = useReducedMotion();
  const router = useRouter();
  const user = useAuthUser().data;
  const root = useRef<HTMLDivElement>(null);
  const heroEnd = useRef<HTMLDivElement>(null);
  const coverflow = useRef<CoverflowHandle>(null);
  const cardEl = useRef<HTMLElement | null>(null);
  const [compact, setCompact] = useState(false);
  const [active, setActive] = useState('home');
  const [sheet, setSheet] = useState<{ i: number; from: SheetRect } | null>(null);

  // Signed-in visitors belong on their dashboard. Client-side (auth is Firebase in the browser), so the static page
  // still prerenders and paints immediately for everyone else.
  useEffect(() => {
    if (user) router.replace('/dashboard');
  }, [user, router]);

  // Scroll reveals: a data attribute, so React never wipes it on re-render.
  useEffect(() => {
    const items = Array.from(root.current?.querySelectorAll('[data-rv]') ?? []);
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es)
          if (e.isIntersecting) {
            e.target.setAttribute('data-in', '');
            io.unobserve(e.target);
          }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.1 },
    );
    items.forEach((x) => io.observe(x));
    return () => io.disconnect();
  }, []);

  // Nav state, current section (scroll-spy) and the 3D ornament formation per section.
  useEffect(() => {
    const el = root.current;
    const end = heroEnd.current;
    if (!el || !end) return;
    const io = new IntersectionObserver((es) => {
      for (const e of es) setCompact(!e.isIntersecting && e.boundingClientRect.top < 0);
    });
    io.observe(end);
    const spy = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (!e.isIntersecting) continue;
          const d = (e.target as HTMLElement).dataset;
          if (d.spy) setActive(d.spy);
          useScene.getState().setFormation((d.formation as FormationName | undefined) ?? null);
        }
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    el.querySelectorAll('[data-formation]').forEach((s) => spy.observe(s));
    return () => {
      io.disconnect();
      spy.disconnect();
      useScene.getState().setFormation(null);
    };
  }, []);

  const goSection = useCallback(
    (id: string) => {
      if (id === 'ai') {
        coverflow.current?.goTo(LANDING_FEATURES.findIndex((f) => f.id === 'ai'));
        id = 'features';
      }
      const target = root.current?.querySelector<HTMLElement>(`[data-spy="${id}"]`);
      target?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    },
    [reduced],
  );

  const openSheet = useCallback((i: number, el: HTMLElement) => {
    cardEl.current = el;
    const r = rectOf(el);
    if (r) setSheet({ i, from: r });
  }, []);

  const closed = useCallback(() => setSheet(null), []);
  // back to the carousel once the sheet is gone (the page is inert until that render)
  useEffect(() => {
    if (!sheet && cardEl.current) coverflow.current?.focus();
  }, [sheet]);

  return (
    <div
      ref={root}
      className={`rw-root ${sans.variable} ${serif.variable}`}
      data-script={meta.font !== 'latin' ? '' : undefined}
    >
      {/* inert while the sheet is open: focus and screen readers stay inside the dialog */}
      <div inert={!!sheet}>
        <Nav active={active} compact={compact} reduced={reduced} onGo={goSection} />
        <main>
          <Hero heroEnd={heroEnd} reduced={reduced} />
          <FeatureCoverflow
            ref={coverflow}
            reduced={reduced}
            rtl={meta.dir === 'rtl'}
            hidden={sheet ? sheet.i : -1}
            paused={!!sheet}
            onOpen={openSheet}
            onGo={goSection}
          />
          <Philosophy reduced={reduced} />
          <Bento onGo={goSection} />
          <Pricing />
          <FactsStrip />
        </main>
        <Footer onGo={goSection} />
      </div>
      {sheet && (
        <FeatureSheet
          index={sheet.i}
          from={sheet.from}
          reduced={reduced}
          getRect={() => rectOf(cardEl.current)}
          onClosed={closed}
        />
      )}
    </div>
  );
}
