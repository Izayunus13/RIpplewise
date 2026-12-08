'use client';

import { Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { easing } from 'maath';
import { MOOD_ACCENT, MOOD_ACCENT_LIGHT, pointer } from '../shared';
import { useScene, type Quality } from '../store';

const CAM_Z = 10;

/**
 * Background ornaments in the root scene: drifting particles only. The floating glass droplets (and the per-route
 * "formations" that placed them) were removed at the owner's request on 2026-12-08.
 */
export function Ornaments({ quality }: { quality: Quality }) {
  const mood = useScene((s) => s.mood);
  const theme = useScene((s) => s.theme);

  useFrame(({ camera }, delta) => {
    // scroll parallax (particles trail the page) and a subtle cursor drift
    const scroll = Math.min(window.scrollY, 2400) * 0.0012;
    easing.damp3(camera.position, [pointer.x * 0.35, pointer.y * 0.22 - scroll, CAM_Z], 0.6, Math.min(delta, 0.05));
    camera.lookAt(0, -scroll, 0);
  });

  if (quality === 'low') return null;
  return (
    <Sparkles
      count={quality === 'high' ? 60 : 28}
      scale={[16, 9, 6]}
      position={[0, 0, -2]}
      size={2.2}
      speed={0.25}
      opacity={0.5}
      color={(theme === 'light' ? MOOD_ACCENT_LIGHT : MOOD_ACCENT)[mood]}
    />
  );
}
