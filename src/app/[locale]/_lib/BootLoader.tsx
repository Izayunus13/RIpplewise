'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import LiquidWaveSpinner, { TextMorph } from '@/components/ui/spinner-10';
import { localeMeta, type Locale } from '@/i18n/locales';
import { HeaderLogo, useScene } from '@/three';

const MIN_MS = 700; // long enough to read as intentional, not a flash
const MAX_MS = 5000; // never hold the page longer than this, ready or not
const FADE_MS = 600; // keep in sync with .rw-loader's transition in globals.css
// Scripts whose letters join or reorder: the status line blurs in per word there, not per letter.
const JOINED = new Set(['arabic', 'devanagari', 'bengali', 'thai']);

/** Resolves once Plip is drawn by the 3D canvas, or right away when the page has no Plip or runs without WebGL. */
function plipReady(): Promise<void> {
  return new Promise((resolve) => {
    const settled = () => {
      const s = useScene.getState();
      return s.ready || s.quality === 'static' || !document.querySelector('[data-plip]');
    };
    // two frames after `ready`, so the first 3D frame is on screen when the cover lifts
    const done = () => requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    if (settled()) return done();
    const off = useScene.subscribe(() => {
      if (!settled()) return;
      off();
      done();
    });
  });
}

/**
 * Cover shown on a fresh load (owner request 2026-12-08): page-coloured, so it follows light/dark from the first paint,
 * with the RW mark filling with liquid (components/ui/spinner-10), the wordmark and a status line. It lifts with a
 * fade once fonts, the page and the 3D Plip are ready; until then the landing entrance animations wait (globals.css), so they play in view instead of under the cover. Client navigations never
 * show it: the layout keeps it unmounted after the first load.
 */
export function BootLoader() {
  const t = useTranslations('Common');
  const font = localeMeta[useLocale() as Locale].font;
  const ref = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const start = performance.now();
    let timer = 0;
    let alive = true;
    const loaded = new Promise<void>((r) => (document.readyState === 'complete' ? r() : window.addEventListener('load', () => r(), { once: true })));
    // after fonts + load, SceneRoot has picked the 3D tier, so plipReady() sees the real quality
    const ready = Promise.all([document.fonts?.ready, loaded]).then(plipReady);
    const cap = new Promise<void>((r) => window.setTimeout(r, MAX_MS));
    Promise.race([ready, cap]).then(() => {
      if (!alive) return;
      timer = window.setTimeout(() => {
        el.dataset.out = '';
        timer = window.setTimeout(() => setGone(true), FADE_MS);
      }, Math.max(0, MIN_MS - (performance.now() - start)));
    });
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, []);

  if (gone) return null;
  return (
    <div ref={ref} className="rw-loader" role="status" aria-label={t('loading')}>
      <noscript>
        <style>{'.rw-loader{display:none}'}</style>
      </noscript>
      <LiquidWaveSpinner size="lg" />
      <HeaderLogo className="rw-loader-mark" />
      {/* decorative: the role=status label already says "Loading", a line changing every 2 s would be noise */}
      <span aria-hidden="true">
        <TextMorph
          className="rw-loader-status"
          words={[t('bootReady'), t('bootPlip'), t('bootRipples')]}
          granularity={JOINED.has(font) ? 'word' : 'grapheme'}
        />
      </span>
    </div>
  );
}
