import type { Feasibility } from '@/engine';
import type { Tone } from '@/ui';

export const feasibilityTone = (f: Feasibility): Tone => (f === 'not-realistic' ? 'alert' : f === 'tight' ? 'caution' : 'safe');
