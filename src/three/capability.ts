import type { Quality } from './store';

/** The render tier for this session, picked once at load (ARCHITECTURE §7, amended by cut C6). */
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

