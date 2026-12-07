// Browser entry for Ripplewise AI templates. Server code and Functions import './banks.server' / './notify'.
import type { Snapshot } from '@/engine/types';
import { selectIntent, selectMood, type AiEvent } from './intents';
import { cachedBank, EN, loadBank, renderWithBank, type Rendered } from './render';

export * from './intents';
export type { Bank } from './bank.schema';
export {
  cachedBank, loadBank, REF_LABELS, renderNotificationWith, renderWithBank,
  type Labels, type NotificationText, type NotifyCtx, type RenderCtx, type Rendered,
} from './render';

export interface PickLineArgs {
  locale: string;
  snapshot: Snapshot;
  event: AiEvent;
  history?: readonly string[]; // recent `variant` ids (push result.variant, not the text)
  timezone?: string;
  random?: () => number;
}

/**
 * Plip's bubble: engine snapshot + event → a localized line. Synchronous: answers in English until the
 * locale's bank has loaded (it starts the fetch; `await loadBank(locale)` first to avoid that).
 * Names come back as [[goal:id]] / [[recurring:id]] / [[category:id]] tokens for the UI to resolve.
 */
export function pickLine({ locale, snapshot, event, history, timezone, random }: PickLineArgs): Rendered {
  const bank = cachedBank(locale);
  if (!bank) void loadBank(locale);
  return renderWithBank(bank ?? EN, selectIntent(snapshot, event), {
    currency: snapshot.currency,
    timezone,
    mood: selectMood(snapshot),
    recent: history,
    random,
  });
}
