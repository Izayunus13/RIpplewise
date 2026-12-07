import { easing } from 'maath';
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

/** Light-theme accents (deeper, so rings/blades/sparkles read on dawn water) from the light tokens. */
export const MOOD_ACCENT_LIGHT: Record<Mood, string> = tokens.light.color.mood;

/**
 * Theme blend shared by every 3D part: 0 = night (dark theme), 1 = dawn (light theme). SceneTheme damps it toward
 * the store's theme each frame, so lights, bloom and materials cross over in about 600 ms instead of snapping.
 */
export const look = { light: 0 };
export const mixLook = (dark: number, light: number) => dark + (light - dark) * look.light;
let lookStarted = false;
/** One frame of the night↔dawn blend (smooth time 0.15 s ≈ 600 ms to settle); jumps on the very first frame. */
export function stepLook(target: 0 | 1, delta: number, bloom?: { intensity: number } | null) {
  if (!lookStarted) look.light = target;
  lookStarted = true;
  easing.damp(look, 'light', target, 0.15, Math.min(delta, 0.05));
  if (bloom) bloom.intensity = mixLook(0.9, 0.35); // stronger bloom on the light blades at night
}
/** Key light: cool moonlight at night, warm sunrise at dawn. */
export const KEY_NIGHT = new THREE.Color('#DCE8FF');
export const KEY_DAWN = new THREE.Color('#FFE3C2');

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
