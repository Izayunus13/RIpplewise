'use client';
import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import styles from './spinner-10.module.css';

/*
 * Liquid wave spinner (pasted "spinner-10", adapted 2026-12-08): the liquid fills the RW monogram instead of a
 * circle, in the brand blues. Ported from motion to CSS keyframes so it moves from the first paint, before any
 * script loads (it is the boot cover), and so the root layout carries no animation library. Durations are fixed:
 * every load looks the same (no Math.random). Reduced motion: filled, still.
 */

/** RW monogram, same shapes as brand/logo/ripplewise-mark-mono.svg (viewBox 17 59 284 132). They overlap; the clip unions them. */
const MARK = [
  'M51 59H76L110 113H85Z',
  'M76 59H120A43 43 0 0 1 120 145V123A21 21 0 0 0 120 81H76Z',
  'M60 123H120V145H72L43 191H17Z',
  'M105 145H130L159 191H134Z',
  'M217 59H242L158 191H133Z',
  'M197 157L219 191H192L184 178Z',
  'M276 59H301L219 191H192Z',
];

// Two periods of a gentle wave (period 300, crest band y 3.5–18) with a deep body below, so it can slide one period.
const WAVE =
  'M0 18.25C33.7 18.25 49.5 7.75 80.3 7.75C111 7.75 125.3 18.25 150 18.25C174.3 18.25 198.7 3.5 228.8 3.5C259 3.5 269.8 18.25 300 18.25' +
  'C333.7 18.25 349.5 7.75 380.3 7.75C411 7.75 425.3 18.25 450 18.25C474.3 18.25 498.7 3.5 528.8 3.5C559 3.5 569.8 18.25 600 18.25V400H0Z';

type Granularity = 'grapheme' | 'word';

/** Cycles through `words`; each one blurs in piece by piece (graphemes, or words for scripts whose letters join). */
export function TextMorph({
  words,
  interval = 2000,
  granularity = 'grapheme',
  className,
}: {
  words: string[];
  interval?: number;
  granularity?: Granularity;
  className?: string;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (words.length < 2) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % words.length), interval);
    return () => window.clearInterval(timer);
  }, [words.length, interval]);

  const parts = useMemo(
    () => Array.from(new Intl.Segmenter(undefined, { granularity }).segment(words[index] ?? ''), (s) => s.segment),
    [words, index, granularity],
  );

  if (!words.length) return null;
  return (
    <span key={index} className={cn(styles.morph, className)}>
      {parts.map((p, i) => (
        <span key={i} className={styles.piece} style={{ '--i': i } as CSSProperties}>
          {p === ' ' ? ' ' : p}
        </span>
      ))}
    </span>
  );
}

const SIZE = { sm: 96, md: 150, lg: 210 } as const;

export type LiquidWaveSpinnerProps = {
  size?: keyof typeof SIZE;
  /** Status lines under the mark; none = no text. */
  words?: string[];
  interval?: number;
  granularity?: Granularity;
  className?: string;
};

export default function LiquidWaveSpinner({ size = 'md', words, interval = 2000, granularity, className }: LiquidWaveSpinnerProps) {
  const id = useId();
  const clip = `${id}-clip`;
  const fill = `${id}-fill`;
  const back = `${id}-back`;
  const front = `${id}-front`;

  return (
    <div className={cn(styles.root, className)}>
      <svg className={styles.mark} viewBox="9 51 300 148" width={SIZE[size]} aria-hidden="true">
        <defs>
          <clipPath id={clip}>
            {MARK.map((d) => (
              <path key={d} d={d} />
            ))}
          </clipPath>
          <linearGradient id={fill} gradientUnits="userSpaceOnUse" x1="17" y1="59" x2="301" y2="191">
            <stop offset="0" className={styles.stopA} />
            <stop offset="0.5" className={styles.stopB} />
            <stop offset="1" className={styles.stopC} />
          </linearGradient>
          {/* the waves only cut the shape, so the gradient stays put while they slide */}
          <mask id={back} maskUnits="userSpaceOnUse" x="9" y="51" width="300" height="148">
            <g className={cn(styles.level, styles.back)}>
              <g className={cn(styles.drift, styles.driftBack)}>
                <path d={WAVE} fill="#fff" />
              </g>
            </g>
          </mask>
          <mask id={front} maskUnits="userSpaceOnUse" x="9" y="51" width="300" height="148">
            <g className={styles.level}>
              <g className={styles.drift}>
                <path d={WAVE} fill="#fff" />
              </g>
            </g>
          </mask>
        </defs>
        <g className={styles.track}>
          {MARK.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
        <g clipPath={`url(#${clip})`} fill={`url(#${fill})`}>
          <rect x="9" y="51" width="300" height="148" opacity={0.4} mask={`url(#${back})`} />
          <rect x="9" y="51" width="300" height="148" mask={`url(#${front})`} />
        </g>
      </svg>
      {!!words?.length && <TextMorph words={words} interval={interval} granularity={granularity} className={styles.text} />}
    </div>
  );
}
