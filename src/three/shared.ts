import * as THREE from 'three';
import tokens from '../../design-system/tokens.json';
import type { Mood } from './store';

/** Accent per mood (rings, rods, sparkles) straight from the design tokens. */
export const MOOD_ACCENT: Record<Mood, string> = tokens.color.mood;
/** Plip's body tint: celebrating keeps the aqua body and shows violet only in its accents. */
export const MOOD_BODY: Record<Mood, string> = { ...tokens.color.mood, celebrating: tokens.color.primary.base };
export const AQUA = tokens.color.primary.base;
export const AQUA_SOFT = tokens.color.primary.soft;
export const VIOLET = tokens.color.accent.base;

/**
 * Window-level pointer in client pixels and NDC (-1..1, y up). drei's View rebinds the canvas event source to its
 * own element, so state.pointer stops tracking the whole page once a PlipView mounts.
 */
export const pointer = { x: 0, y: 0, clientX: -1, clientY: -1 };
if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointermove',
    (e) => {
      pointer.clientX = e.clientX;
      pointer.clientY = e.clientY;
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = 1 - (e.clientY / window.innerHeight) * 2;
    },
    { passive: true },
  );
}

/** Teardrop lathe (tip up, radius 1) using the same profile as assets-src/blender/rw_common.droplet_radius. */
export function dropletGeometry(segments = 24, rings = 20): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = (Math.PI * i) / rings;
    pts.push(new THREE.Vector2(Math.sin(t) * Math.sin(t / 2), Math.cos(t)));
  }
  return new THREE.LatheGeometry(pts, segments);
}
