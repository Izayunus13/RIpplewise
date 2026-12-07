import styles from './HeaderLogo.module.css';

/**
 * Header logo: the 3D RW monogram (assets-src/blender/logo.py → public/brand/rw-logo.webp, 144 px tall, raised with a
 * soft shadow). A light sweep crosses the letters on a fixed 7 s loop, masked to the mark (off under reduced
 * motion). Decorative: the "Ripplewise" wordmark next to it carries the name.
 */
export function HeaderLogo({ className }: { className?: string }) {
  return (
    <span className={[styles.logo, className].filter(Boolean).join(' ')} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny fixed asset; next/image adds nothing here */}
      <img src="/brand/rw-logo.webp" alt="" width={258} height={144} decoding="async" fetchPriority="high" />
    </span>
  );
}

