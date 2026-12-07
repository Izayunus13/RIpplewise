'use client';
// Motion helpers for the landing page. springStep / loopOffset / cardPose keep the reference template's maths
// (see CREDITS.md); the hooks are small typed versions of its useInView / useReducedMotion.
import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';

/** Shared easing of every landing transition. */
export const EASE = 'cubic-bezier(.2,.8,.2,1)';

/** One step of a damped spring (semi-implicit Euler). Returns [position, velocity]. */
export function springStep(x: number, v: number, target: number, dt: number, k = 170, c = 24): [number, number] {
  const nv = v + ((target - x) * k - v * c) * dt;
  return [x + nv * dt, nv];
}

/** Signed distance of card i from the carousel position on a loop of n cards, in [-n/2, n/2). */
export function loopOffset(i: number, pos: number, n: number): number {
  return ((((i - pos) % n) + n + n / 2) % n) - n / 2;
}

export type CardPose = { x: number; scale: number; rotate: number; z: number; opacity: number };

/** Where a card sits on the curve, given its offset from the centre and the spacing to its neighbours. */
export function cardPose(d: number, gap1: number, gap2: number): CardPose {
  const a = Math.abs(d);
  const s = d < 0 ? -1 : 1;
  const x = s * (gap1 * Math.min(a, 1) + gap2 * Math.max(a - 1, 0));
  const scale = 1 - 0.14 * Math.min(a, 1) - 0.11 * Math.min(Math.max(a - 1, 0), 1.5);
  const rotate = s * (15 * Math.min(a, 1) + 5 * Math.min(Math.max(a - 1, 0), 1.5));
  const z = -a * 10;
  const opacity = a <= 2.05 ? 1 : Math.max(0, 1 - (a - 2.05) / 0.35);
  return { x, scale, rotate, z, opacity };
}

/**
 * Splits a paragraph into ink-in tokens with Intl.Segmenter, so languages without spaces (zh, ja, th) still get
 * one token per word. Spaces and punctuation stick to the word before them.
 */
export function inkTokens(text: string, locale: string): string[] {
  const out: string[] = [];
  for (const s of new Intl.Segmenter(locale, { granularity: 'word' }).segment(text)) {
    if (s.isWordLike || !out.length) out.push(s.segment);
    else out[out.length - 1] += s.segment;
  }
  return out;
}

const reducedQuery = '(prefers-reduced-motion: reduce)';
function subscribeReduced(cb: () => void) {
  const m = window.matchMedia(reducedQuery);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
}

/** prefers-reduced-motion, live. false on the server (the CSS media query still covers the first paint). */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(reducedQuery).matches,
    () => false,
  );
}

/** True once the element has scrolled into view (stays true). */
export function useInView(ref: RefObject<Element | null>, margin = '0px 0px -12% 0px'): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: margin, threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin, seen]);
  return seen;
}
