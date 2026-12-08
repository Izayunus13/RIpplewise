'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { easing } from 'maath';
import { useEffect, useRef } from 'react';
import type { PerspectiveCamera } from 'three';

const SETTLE_S = 2.4; // replaces the reference hero's 2.4 s image zoom
const SETTLE_FROM = 1.14;

/**
 * Landing hero camera (PROMPT §18.4): a 2.4 s "settle" from 1.14× zoom when the hero appears, then the hero
 * parallax (scene drifts up by scroll × 0.32 and zooms to 1 + progress / 12). Driven by the element marked
 * [data-hero-camera]; it uses zoom + view offset only, so it never fights Ornaments over camera.position.
 * Without a hero on the page it eases back to the plain camera.
 */
export function HeroCamera() {
  const get = useThree((s) => s.get);
  const state = useRef({ el: null as Element | null, booted: false, start: 0, y: 0, z: 1, active: false });

  useEffect(
    () => () => {
      const camera = get().camera as PerspectiveCamera;
      camera.clearViewOffset();
      camera.zoom = 1;
      camera.updateProjectionMatrix();
    },
    [get],
  );

  useFrame(({ camera: cam, clock, size }, delta) => {
    const camera = cam as PerspectiveCamera;
    const st = state.current;
    const now = clock.elapsedTime;
    // the settle starts when the boot cover lifts (app/[locale]/_lib/BootLoader), so it plays in view
    if (!st.booted) st.booted = !document.querySelector('.rw-loader:not([data-out])');
    if (!st.el?.isConnected || !st.booted) {
      st.el = document.querySelector('[data-hero-camera]');
      st.start = now;
    }
    let ty = 0;
    let tz = 1;
    let settle = 1;
    if (st.el) {
      const r = st.el.getBoundingClientRect();
      if (r.bottom > 0 && r.height > 0) {
        const y = Math.min(Math.max(-r.top, 0), r.height);
        ty = y * 0.32;
        tz = 1 + y / r.height / 12;
      }
      const k = Math.min(1, (now - st.start) / SETTLE_S);
      settle = 1 + (SETTLE_FROM - 1) * (1 - k) ** 4; // ease-out, close to the reference cubic-bezier(.2,.8,.2,1)
    }
    const dt = Math.min(delta, 0.05);
    easing.damp(st, 'y', ty, 0.08, dt);
    easing.damp(st, 'z', tz, 0.08, dt);
    const zoom = st.z * settle;
    const idle = Math.abs(st.y) < 0.05 && Math.abs(zoom - 1) < 1e-4;
    if (idle && !st.active) return;
    st.active = !idle;
    camera.zoom = idle ? 1 : zoom;
    if (idle) camera.clearViewOffset();
    else camera.setViewOffset(size.width, size.height, 0, st.y, size.width, size.height);
    camera.updateProjectionMatrix();
  });

  return null;
}
