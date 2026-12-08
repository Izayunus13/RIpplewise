import { Exo_2 } from 'next/font/google';
import styles from './HeaderLogo.module.css';

// The brand name is never translated, so latin is enough. Heavy italic echoes the slanted strokes of the RW mark.
const wordmark = Exo_2({ subsets: ['latin'], weight: '800', style: 'italic', display: 'swap' });

/**
 * Header logo: the "Ripplewise" wordmark (owner request 2026-12-08: text only in the header, the RW mark stays the
 * tab/app icon). Blue gradient from the §19 palette, a raised edge + soft shadow, and the fixed-loop light sweep.
 */
export function HeaderLogo({ className }: { className?: string }) {
  return (
    <span className={[styles.logo, wordmark.className, className].filter(Boolean).join(' ')} translate="no">
      Ripplewise
    </span>
  );
}
