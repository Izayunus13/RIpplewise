import styles from './HeaderLogo.module.css';

/**
 * Header logo mark (no WebGL): a Cycles-rendered loop of the glass droplet, swaying so the R turns through the
 * water's refraction, bobbing with a little squash, glints travelling as the key light drifts. An animated WebP that
 * loops forever, identical each time (assets-src/blender/logo.py --loop, assets-src/scripts/logo-loop.mjs).
 * Reduced motion gets frame 0 as a still. Decorative: the "Ripplewise" wordmark next to it carries the name.
 * Sized clamp(28px, 1.2vw + 22px, 40px).
 */
export function HeaderLogo({ className }: { className?: string }) {
  return (
    <span className={[styles.logo, className].filter(Boolean).join(' ')} aria-hidden="true">
      <picture>
        <source
          media="(prefers-reduced-motion: reduce)"
          type="image/webp"
          srcSet="/brand/logo-40.webp 1x, /brand/logo-80.webp 2x, /brand/logo-120.webp 3x"
        />
        <source type="image/webp" srcSet="/brand/logo-loop-80.webp" />
        <img src="/brand/logo-80.webp" alt="" width={LOGO_W} height={40} decoding="async" draggable={false} />
      </picture>
    </span>
  );
}

// width at 40 px tall, from the union crop of the loop frames (logo-loop.mjs prints the aspect)
const LOGO_W = 28;
