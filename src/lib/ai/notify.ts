// Push notification text for Functions / server: every bank bundled, synchronous. Browser: loadBank + renderNotificationWith.
import type { Trigger } from '@/engine/types';
import { bankFor } from './banks.server';
import { renderNotificationWith, type NotificationText, type NotifyCtx } from './render';

export type { NotificationText, NotifyCtx };

/** Trigger → { title, body } in the user's locale (profile.locale). Never throws; English fallback. */
export const renderNotification = (locale: string, trigger: Trigger, ctx: NotifyCtx): NotificationText =>
  renderNotificationWith(bankFor(locale), trigger, ctx);
