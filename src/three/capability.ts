import type { Quality } from './store';

/** Initial tier before PerformanceMonitor measures anything (ARCHITECTURE §7, amended by cut C6). */
export function detectQuality(): Quality {
  if (typeof window === 'undefined') return 'static';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'static';
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (memory !== undefined && memory <= 2) return 'static';
  if (!hasWebGL()) return 'static';
  return window.matchMedia('(pointer: coarse)').matches ? 'medium' : 'high';
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext(); // free the probe context right away
    return gl !== null;
  } catch {
    return false;
  }
}

const ORDER: Quality[] = ['static', 'low', 'medium', 'high'];

/** One tier down; below "low" the scene gives up and shows static renders. */
export function stepDown(q: Quality): Quality {
  return ORDER[Math.max(0, ORDER.indexOf(q) - 1)];
}

/** One tier up, never above the tier the device started with. */
export function stepUp(q: Quality, ceiling: Quality): Quality {
  return ORDER[Math.min(ORDER.indexOf(ceiling), ORDER.indexOf(q) + 1)];
}
