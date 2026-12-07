/**
 * Cards of the landing-page feature coverflow (PROMPT §18.5). Copy lives in messages under Landing.features.items.<id>;
 * this file only decides order, artwork, plan badge and whether the detail sheet shows the example Plip chat.
 */
export type LandingFeatureId = 'ai' | 'runout' | 'warnings' | 'safe' | 'goals' | 'languages';

export type LandingFeature = {
  id: LandingFeatureId;
  /** Artwork on the card and in the sheet: a Plip render (public/brand/plip) or a token-coloured illustration. */
  art: { plip: 'calm' | 'worried' | 'celebrating' } | { scene: 'runout' | 'safe' | 'languages' };
  /** Plan badge: the feature is in Free; "freePlus" = more of it on Plus and up (see src/config/plans.ts). */
  badge: 'free' | 'freePlus';
  /** Sheet shows a static example conversation with Plip (labelled "Example"). */
  demo?: boolean;
};

export const LANDING_FEATURES: readonly LandingFeature[] = [
  { id: 'ai', art: { plip: 'calm' }, badge: 'freePlus', demo: true },
  { id: 'runout', art: { scene: 'runout' }, badge: 'free' },
  { id: 'warnings', art: { plip: 'worried' }, badge: 'freePlus' },
  { id: 'safe', art: { scene: 'safe' }, badge: 'free' },
  { id: 'goals', art: { plip: 'celebrating' }, badge: 'freePlus' },
  { id: 'languages', art: { scene: 'languages' }, badge: 'free' },
];

/** Steps in each sheet's "How it works" list (messages: …items.<id>.steps.s1…s3). */
export const FEATURE_STEPS = ['s1', 's2', 's3'] as const;
/** Cells of each sheet's meta grid (messages: …items.<id>.meta.<key>). */
export const FEATURE_META = ['available', 'works', 'updates', 'privacy'] as const;
