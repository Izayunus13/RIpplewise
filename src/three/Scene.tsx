'use client';

import { PerformanceMonitor, View } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { usePathname } from 'next/navigation';
import type { BloomEffect } from 'postprocessing';
import { Suspense, useMemo, useRef, type RefObject } from 'react';
import { Ornaments } from './background/Ornaments';
import { useRouteFormation } from './background/useRouteFormation';
import { stepDown, stepUp } from './capability';
import { HeroCamera } from './HeroCamera';
import { stepLook } from './shared';
import { useScene } from './store';

/**
 * The one shared canvas (fixed, behind the page). Render order per frame:
 *   0.5 viewport reset: drei View leaves gl's viewport at its own rect after scissoring
 *   1. background ornaments (with bloom on the high tier)   priority 1
 *   2. depth clear, so Plip views never depth-test against the background   priority 2
 *   3. each PlipView via drei View (scissored)   priority 3
 * Tiers (ARCHITECTURE §7 + cut C6): high = bloom, DPR ≤ 2 · medium = no post, DPR ≤ 1.5 · low = DPR 1, fewer
 * ornaments · static = no canvas (SceneRoot unmounts this; PlipView shows its WebP).
 */
export default function Scene() {
  const quality = useScene((s) => s.quality);
  const ceiling = useRef(quality); // never climb above the tier the device started with
  const formation = useRouteFormation();
  const bloom = useRef<BloomEffect>(null);
  const pathname = usePathname();
  const rtl = useMemo(() => pathname !== null && document.documentElement.dir === 'rtl', [pathname]);

  return (
    <Canvas
      aria-hidden="true"
      // z-index 0, not -1: <body> paints the page gradient, which would cover a negative layer. Page content sits
      // above in the layout's `relative z-10` wrapper.
      style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none' }}
      eventSource={document.documentElement}
      eventPrefix="client"
      camera={{ position: [0, 0, 10], fov: 40 }}
      dpr={quality === 'high' ? [1, 2] : quality === 'medium' ? [1, 1.5] : 1}
      gl={{ alpha: true, antialias: quality !== 'low', powerPreference: 'high-performance' }}
    >
      <PerformanceMonitor
        flipflops={3}
        onDecline={() => useScene.getState().setQuality(stepDown(useScene.getState().quality))}
        onIncline={() => useScene.getState().setQuality(stepUp(useScene.getState().quality, ceiling.current))}
        onFallback={() => useScene.getState().setQuality('static')}
      />
      <SceneTheme bloom={bloom} />
      <ResetViewport />
      <HeroCamera />
      <Suspense fallback={null}>
        <Ornaments formation={formation} quality={quality} rtl={rtl} />
      </Suspense>
      {quality === 'high' ? (
        <EffectComposer renderPriority={1} multisampling={0}>
          <Bloom ref={bloom} mipmapBlur intensity={0.9} luminanceThreshold={0.85} luminanceSmoothing={0.2} />
        </EffectComposer>
      ) : (
        <BackgroundPass />
      )}
      <ClearDepth />
      <View.Port />
    </Canvas>
  );
}

function BackgroundPass() {
  useFrame(({ gl, scene, camera }) => gl.render(scene, camera), 1);
  return null;
}

function ResetViewport() {
  useFrame(({ gl, size }) => gl.setViewport(0, 0, size.width, size.height), 0.5);
  return null;
}

/** Damps the shared night↔dawn blend toward the site theme (~600 ms) and softens bloom at dawn. */
function SceneTheme({ bloom }: { bloom: RefObject<BloomEffect | null> }) {
  const theme = useScene((s) => s.theme);
  useFrame((_, delta) => stepLook(theme === 'light' ? 1 : 0, delta, bloom.current));
  return null;
}

function ClearDepth() {
  useFrame(({ gl }) => gl.clearDepth(), 2);
  return null;
}
