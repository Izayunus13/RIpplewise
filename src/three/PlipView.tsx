'use client';

import dynamic from 'next/dynamic';
import styles from './PlipView.module.css';
import { useScene } from './store';

export type PlipSize = 'sm' | 'md' | 'lg';

const PlipPortal = dynamic(() => import('./plip/PlipPortal'), { ssr: false });

/**
 * DOM anchor where Plip renders from the shared canvas (drei View). Shows a static render of the current
 * mood until the canvas is ready, and permanently when the tier is "static" (no WebGL, reduced motion,
 * weak device). Callers render the speech bubble (PlipCard, onboarding, chat) so it never covers headings.
 *
 * Note: ancestors must not use backdrop-filter (add `[backdrop-filter:none]!` to a glass card around it); the canvas
 * sits behind the page, so a blurred glass card would blur Plip too.
 */
export function PlipView({ className, size = 'md' }: { className?: string; size?: PlipSize }) {
  const quality = useScene((s) => s.quality);
  const ready = useScene((s) => s.ready);
  const mood = useScene((s) => s.mood);
  const live = quality !== 'static';

  return (
    <div className={[styles.root, styles[size], className].filter(Boolean).join(' ')} data-mood={mood} data-plip="">
      {live && <PlipPortal className={styles.view} />}
      {/* eslint-disable-next-line @next/next/no-img-element -- static fallback, sized by CSS, no optimizer needed */}
      <img
        className={styles.fallback}
        data-hidden={live && ready ? '' : undefined}
        src={`/brand/plip/${mood}.webp`}
        alt=""
        aria-hidden="true"
        decoding="async"
      />
    </div>
  );
}
