import { create } from 'zustand';
import type { FormationName } from './background/formations';

export type Mood = 'calm' | 'worried' | 'alarmed' | 'celebrating';
/** high: bloom + DPR ≤ 2 · medium: no post · low: DPR 1, fewer instances · static: no WebGL, images only */
export type Quality = 'high' | 'medium' | 'low' | 'static';
export type SceneTheme = 'light' | 'dark';

type SceneState = {
  mood: Mood;
  setMood: (mood: Mood) => void;
  /** Latest Ripplewise AI line shown in Plip's speech bubble (also announced to screen readers). */
  bubble: string | null;
  setBubble: (text: string | null) => void;
  /** Timestamp of the last celebrate() call; Plip spins and sparkles when it changes. */
  celebratedAt: number;
  celebrate: () => void;
  quality: Quality;
  setQuality: (quality: Quality) => void;
  /** Overrides the route's ornament formation, e.g. "pricing" while the landing pricing section is in view. */
  formation: FormationName | null;
  setFormation: (formation: FormationName | null) => void;
  /** Resolved site theme (§18.10): dark = night water, light = dawn water. SceneRoot mirrors next-themes into it. */
  theme: SceneTheme;
  setTheme: (theme: SceneTheme) => void;
  /** True once the canvas has rendered Plip, so static fallbacks can step aside. */
  ready: boolean;
  setReady: (ready: boolean) => void;
};

export const useScene = create<SceneState>()((set) => ({
  mood: 'calm',
  setMood: (mood) => set({ mood }),
  bubble: null,
  setBubble: (bubble) => set({ bubble }),
  celebratedAt: 0,
  celebrate: () => set({ celebratedAt: Date.now() }),
  quality: 'static', // SceneRoot detects the real tier on mount; nothing WebGL before that
  setQuality: (quality) => set({ quality }),
  formation: null,
  setFormation: (formation) => set({ formation }),
  theme: 'dark',
  setTheme: (theme) => set({ theme }),
  ready: false,
  setReady: (ready) => set({ ready }),
}));

// dev/e2e handle: window.__rwScene.getState().setMood("worried") from the console or Playwright
if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  (window as unknown as { __rwScene: typeof useScene }).__rwScene = useScene;
}
