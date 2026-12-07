'use client';
import { useEffect, useRef } from 'react';
import { useBackgroundMotion } from './backgroundMotion';

/**
 * Soft gradient behind every page (replaces the §19 flow field, owner request 2026-12-08). Colours come from the
 * theme tokens; the section under the middle of the viewport (`data-flow`) picks the mix, and CSS eases between
 * them. "Background animation" on = a slow fixed-loop drift; off or reduced motion = still.
 */
export function GradientBackground() {
  const ref = useRef<HTMLDivElement>(null);
  const motion = useBackgroundMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let queued = 0;
    const pick = () => {
      queued = 0;
      const mid = window.innerHeight / 2;
      let section = 'hero';
      // Later in document order = deeper, so the innermost section under the middle line wins.
      document.querySelectorAll<HTMLElement>('[data-flow]').forEach((s) => {
        const r = s.getBoundingClientRect();
        if (r.top <= mid && r.bottom >= mid) section = s.dataset.flow ?? section;
      });
      if (el.dataset.section !== section) el.dataset.section = section;
    };
    const queue = () => {
      if (!queued) queued = requestAnimationFrame(pick);
    };
    pick();
    // Route changes swap the page under the layout; re-pick when sections appear or leave.
    const dom = new MutationObserver(queue);
    dom.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      if (queued) cancelAnimationFrame(queued);
      dom.disconnect();
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, []);

  return <div ref={ref} aria-hidden="true" className="rw-gradient-bg" data-section="hero" data-motion={motion ? 'on' : 'off'} />;
}
