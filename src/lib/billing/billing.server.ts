import 'server-only';
import { paddleProvider } from './paddle.server';
import type { BillingProvider } from './provider';

/** The one place that picks the payment provider (DECISIONS P1/P6). */
export const getBillingProvider = (): BillingProvider => paddleProvider();
