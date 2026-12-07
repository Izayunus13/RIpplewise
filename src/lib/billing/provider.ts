// Provider-agnostic billing interface (PROMPT §16.4, DECISIONS P6). Route handlers only talk to this.
import type { Interval, PlanId } from '@/config/plans';
import type { BillingEvent } from './lifecycle';

/** What the browser needs to open a hosted checkout. Card data never touches our servers. */
export type CheckoutConfig = {
  provider: 'paddle';
  environment: 'sandbox' | 'production';
  clientToken: string;
  priceId: string;
  customData: { uid: string };
  email?: string;
};

export type ChangeTiming = 'now' | 'period-end';

export interface BillingProvider {
  readonly id: 'paddle';
  /** False when keys or price ids are missing: the UI then says paid plans open soon. */
  configured(): boolean;
  checkout(input: { uid: string; email?: string; plan: Exclude<PlanId, 'free'>; interval: Interval }): CheckoutConfig;
  /** Verifies the signature on the raw body and maps the event; throws WebhookError when it is not genuine. */
  parseWebhook(rawBody: string, headers: Headers, now: number): BillingEvent;
  /** Upgrades bill the prorated difference now; downgrades start at the next renewal (§16.5). */
  changePlan(subscriptionId: string, plan: Exclude<PlanId, 'free'>, interval: Interval, timing: ChangeTiming): Promise<void>;
  /** Cancel at the end of the paid period (§16.5: access continues until then). */
  cancel(subscriptionId: string): Promise<void>;
  /** Hosted page for payment method and invoices. */
  portalUrl(customerId: string, subscriptionId?: string): Promise<string>;
}

export class WebhookError extends Error {}
