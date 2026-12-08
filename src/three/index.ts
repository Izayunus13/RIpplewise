/**
 * Ripplewise 3D layer — public API.
 *
 * - <SceneRoot />: mount once in the locale layout (outside routed children). Fixed full-screen canvas at z-index 0
 *   with pointer-events none; page content must sit in a positioned layer above it (the layout's `relative z-10`).
 * - <PlipView size="sm|md|lg" />: where Plip appears (dashboard hero card, landing hero, chat header).
 * - useScene(): mood / setMood, bubble / setBubble, celebrate(), quality, setFormation(name | null) to override the
 *   route formation (landing: setFormation("pricing") while the pricing section is in view, null when it leaves).
 * - <HeaderLogo />: the "Ripplewise" wordmark (gradient text, raised shadow, looping light sweep), no WebGL.
 */
export { SceneRoot } from './SceneRoot';
export { PlipView, type PlipSize } from './PlipView';
export { HeaderLogo } from './HeaderLogo';
export { useScene, type Mood, type Quality } from './store';
export type { FormationName } from './background/formations';
