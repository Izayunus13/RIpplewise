import styles from './HeaderLogo.module.css';

/**
 * Pre-rendered 3D logo mark for the header (no WebGL). Decorative: the "Ripplewise" wordmark next to it
 * carries the name. Sized clamp(28px, 1.2vw + 22px, 40px); WebP at 1x/2x/3x of the 40 px maximum.
 */
export function HeaderLogo({ className }: { className?: string }) {
  return (
    <span className={[styles.logo, className].filter(Boolean).join(' ')} aria-hidden="true">
      <picture>
        <source type="image/webp" srcSet="/brand/logo-40.webp 1x, /brand/logo-80.webp 2x, /brand/logo-120.webp 3x" />
        <img src="/brand/logo-80.webp" alt="" width={LOGO_W} height={40} decoding="async" draggable={false} />
      </picture>
      <span className={styles.shimmer} />
    </span>
  );
}

// width:height of the cropped render (see assets-src/scripts/brand-assets.py)
const LOGO_W = 29;
