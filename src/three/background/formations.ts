/**
 * Ornament layouts per route. x/y are fractions (-1..1) of the visible half-width/height at that depth, so a
 * formation fits any viewport; z is world depth (camera at z = 10). Droplets: [x, y, z, size]; the low tier uses
 * the first four. Keep ornaments out of each page's main text column. Rings: [x, y, z, radius]. Rods (light blades): [x, y, z, angle°, length]; length 0 hides one.
 */
export type Slot = [number, number, number, number];
export type Rod = [number, number, number, number, number];
export type Formation = { droplets: Slot[]; rings: Slot[]; rods: Rod[] };
export type FormationName =
  | 'landing'
  | 'features'
  | 'story'
  | 'bento'
  | 'closing'
  | 'pricing'
  | 'auth'
  | 'onboarding'
  | 'dashboard'
  | 'goals'
  | 'chat'
  | 'settings';

function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, z: number, s: number): Slot[] {
  return Array.from({ length: 8 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / 7) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a), z - (i % 3) * 1.2, s * (1 - (i % 4) * 0.15)];
  });
}

function line(x0: number, y0: number, x1: number, y1: number, z: number, s0: number, s1: number): Slot[] {
  return Array.from({ length: 8 }, (_, i) => {
    const k = i / 7;
    return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + (i % 2 ? 0.06 : -0.06), z - (i % 3), s0 + (s1 - s0) * k];
  });
}

export const FORMATIONS: Record<FormationName, Formation> = {
  landing: {
    // landing hero: centred copy over a night water surface. Concentric ripples spread under the floating Plip,
    // droplets hang at the edges, clear of the headline and the CTA.
    droplets: [
      [-0.86, 0.5, -1.6, 0.26],
      [0.84, 0.42, -2.2, 0.3],
      [-0.7, -0.2, -2.8, 0.2],
      [0.74, -0.32, -1.8, 0.22],
      [-0.92, -0.62, -3.6, 0.16],
      [0.93, 0.86, -3.8, 0.18],
      [-0.55, 0.88, -4.2, 0.14],
      [0.6, -0.78, -3.2, 0.17],
    ],
    rings: [
      [0, -0.28, -2.5, 1.5],
      [0, -0.28, -3.2, 2.7],
      [0, -0.28, -4, 4.1],
    ],
    rods: [
      [-0.94, 0.7, -3.4, 18, 2.2],
      [0.95, -0.5, -3, 18, 2.6],
      [0, 0, 0, 0, 0],
    ],
  },
  features: {
    // coverflow in the middle: ornaments lift above and sink below the cards
    droplets: line(-0.9, 0.86, 0.9, 0.86, -2.6, 0.2, 0.2),
    rings: [
      [-0.9, 0.7, -3, 0.9],
      [0.9, -0.85, -3, 1.1],
      [0.9, -0.85, -3.6, 1.8],
    ],
    rods: [
      [-0.96, 0, -3, 90, 3.6],
      [0.96, 0, -3, 90, 3.6],
      [0, 0, 0, 0, 0],
    ],
  },
  story: {
    // philosophy paragraph: one drop falls, its rings spread to the side of the text
    droplets: arc(-0.62, -0.1, 0.22, 0.5, 60, 300, -2, 0.22),
    rings: [
      [-0.62, -0.1, -2.5, 0.5],
      [-0.62, -0.1, -3, 0.95],
      [-0.62, -0.1, -3.5, 1.45],
    ],
    rods: [
      [0.9, 0.72, -3.4, -24, 2.2],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ],
  },
  bento: {
    droplets: line(-0.9, -0.84, 0.9, -0.84, -2.4, 0.16, 0.26),
    rings: [
      [0.86, 0.78, -3, 1.2],
      [-0.86, 0.78, -3, 1.2],
      [0, 0, 0, 0],
    ],
    rods: [
      [-0.97, -0.2, -3.4, 0, 2.6],
      [0.97, 0.2, -3.4, 0, 2.6],
      [0, 0, 0, 0, 0],
    ],
  },
  closing: {
    droplets: arc(0, 0.1, 0.92, 0.75, 20, 160, -2.4, 0.22),
    rings: [
      [0, -0.95, -2.5, 1.2],
      [0, -0.95, -3.2, 2.1],
      [0, -0.95, -4, 3.2],
    ],
    rods: [
      [-0.9, 0.6, -3, -32, 2.4],
      [0.9, 0.6, -3, 32, 2.4],
      [0, 0, 0, 0, 0],
    ],
  },
  pricing: {
    droplets: line(-0.85, 0.82, 0.85, 0.82, -2, 0.22, 0.22),
    rings: [
      [0, -0.1, -4, 2.6],
      [-0.62, -0.1, -3.5, 1.4],
      [0.62, -0.1, -3.5, 1.4],
    ],
    rods: [
      [-0.62, 0, -3, 90, 4.2],
      [0, 0, -3.6, 90, 5],
      [0.62, 0, -3, 90, 4.2],
    ],
  },
  auth: {
    droplets: arc(0, 0.02, 0.58, 0.72, 0, 315, -2, 0.26),
    rings: [
      [0, 0, -3, 2.1],
      [0, 0, -3.5, 2.8],
      [0, 0, -4, 3.6],
    ],
    rods: [
      [-0.82, 0.6, -2.5, -28, 2.4],
      [0.82, -0.6, -2.5, -28, 2.4],
      [0, 0, 0, 0, 0],
    ],
  },
  onboarding: {
    droplets: line(-0.88, -0.78, 0.88, 0.78, -1.5, 0.18, 0.4),
    rings: [
      [-0.8, -0.75, -2, 1],
      [0, 0, -3, 1.6],
      [0.8, 0.75, -3.5, 2.2],
    ],
    rods: [
      [-0.7, 0.62, -2.5, 42, 2.4],
      [0.7, -0.62, -2.5, 42, 2.4],
      [0, 0, 0, 0, 0],
    ],
  },
  dashboard: {
    droplets: line(-0.9, 0.82, 0.9, 0.62, -2.2, 0.2, 0.3),
    rings: [
      [0.78, 0.66, -3, 1.4],
      [0.78, 0.66, -3.5, 2.1],
      [-0.85, -0.8, -2.5, 1.2],
    ],
    rods: [
      [0.94, 0.1, -2.5, 90, 3.2],
      [0.86, -0.2, -3.4, 90, 2.4],
      [-0.94, -0.3, -3, 90, 2.2],
    ],
  },
  goals: {
    droplets: Array.from({ length: 8 }, (_, i): Slot => [
      0.78 + (i % 2 ? 0.08 : -0.08),
      -0.85 + i * 0.24,
      -1.8 - (i % 3),
      0.16 + i * 0.035,
    ]),
    rings: [
      [0.78, -0.6, -2, 0.9],
      [0.78, 0, -2.6, 1.2],
      [0.78, 0.6, -3.2, 1.5],
    ],
    rods: [
      [0.62, -0.2, -3, 64, 3.4],
      [0.94, 0.3, -3.6, 64, 2.6],
      [-0.9, 0.7, -3, 64, 1.6],
    ],
  },
  chat: {
    droplets: arc(-0.8, -0.45, 0.25, 0.42, -80, 120, -1.6, 0.26),
    rings: [
      [-0.78, -0.35, -3, 1],
      [-0.78, -0.35, -3.4, 1.8],
      [-0.78, -0.35, -3.8, 2.6],
    ],
    rods: [
      [0, -0.92, -3, 0, 5],
      [0.35, -0.82, -3.8, 0, 3],
      [0, 0, 0, 0, 0],
    ],
  },
  settings: {
    droplets: line(0.55, 0.85, 0.95, 0.55, -4, 0.16, 0.2),
    rings: [
      [0.85, 0.75, -4, 1.1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    rods: [
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ],
  },
};

/** Route segment (after the locale) → formation. Unknown app routes get the dashboard layout. */
export const ROUTE_FORMATION: Record<string, FormationName> = {
  '': 'landing',
  pricing: 'pricing',
  'sign-in': 'auth',
  'sign-up': 'auth',
  onboarding: 'onboarding',
  dashboard: 'dashboard',
  add: 'dashboard',
  transactions: 'onboarding',
  budgets: 'dashboard',
  recurring: 'auth',
  notifications: 'dashboard',
  goals: 'goals',
  assistant: 'chat',
  settings: 'settings',
};
