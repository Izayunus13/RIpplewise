'use client';
import { useId } from 'react';
import styles from './HeaderLogo.module.css';

const LETTERS = 'M14 46V18h8.5a7 7 0 0 1 0 14H14M22 32l7.5 14L36 26l6.5 20L50 18';

/**
 * Header logo mark: the RW monogram (brand/logo/ripplewise-mark.svg) inline, so it is crisp at any size and needs no
 * request. A light sweep crosses the tile on a fixed 7 s loop (off under reduced motion). Decorative: the
 * "Ripplewise" wordmark next to it carries the name. Sized clamp(28px, 1.2vw + 22px, 40px).
 */
export function HeaderLogo({ className }: { className?: string }) {
  // gradient ids per instance: the side nav and the phone header each render one, and one of them is display:none
  const id = useId().replace(/[^\w-]/g, '');
  return (
    <span className={[styles.logo, className].filter(Boolean).join(' ')} aria-hidden="true">
      <svg viewBox="0 0 64 64">
        <defs>
          <linearGradient id={`${id}t`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#60A5FA" />
            <stop offset="0.55" stopColor="#2563EB" />
            <stop offset="1" stopColor="#1E3A8A" />
          </linearGradient>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.38" />
            <stop offset="0.48" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="17" fill={`url(#${id}t)`} />
        <rect x="2" y="2" width="60" height="60" rx="17" fill={`url(#${id}s)`} />
        <rect x="2.5" y="2.5" width="59" height="59" rx="16.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.28" />
        <g fill="none" strokeWidth="4.8" strokeLinecap="round" strokeLinejoin="round">
          <path d={LETTERS} stroke="#0B1A4A" strokeOpacity="0.32" transform="translate(0 1.5)" />
          <path d={LETTERS} stroke="#FFFFFF" />
        </g>
      </svg>
    </span>
  );
}
