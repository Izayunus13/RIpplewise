'use client';

import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import { useEffect } from 'react';
import { detectQuality } from './capability';
import { useScene } from './store';

const Scene = dynamic(() => import('./Scene'), { ssr: false });

/**
 * The one persistent WebGL canvas (fixed, full screen, behind content, pointer-events: none).
 * Mount it once in the locale layout, outside the routed children, so routes never remount it.
 * Renders nothing on the server, without WebGL, under prefers-reduced-motion, or on weak devices.
 */
export function SceneRoot() {
  const quality = useScene((s) => s.quality);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    useScene.getState().setTheme(resolvedTheme === 'light' ? 'light' : 'dark');
  }, [resolvedTheme]);

  useEffect(() => {
    const { setQuality } = useScene.getState();
    setQuality(detectQuality());
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setQuality(detectQuality());
    reduced.addEventListener('change', onChange);
    return () => reduced.removeEventListener('change', onChange);
  }, []);

  return quality === 'static' ? null : <Scene />;
}
