import { getBillingProvider } from '@/lib/billing/billing.server';
import { WebhookError } from '@/lib/billing/provider';
import { applyWebhook } from '@/lib/billing/store.server';
import { getAdminDb } from '@/lib/firebase/admin';

/**
 * Payment-provider webhook (§16.4). The signature is checked on the raw body before anything is parsed, each event
 * id is applied once, and only verified events change a subscription. 2xx tells the provider to stop retrying.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const now = Date.now();
  try {
    const event = getBillingProvider().parseWebhook(raw, req.headers, now);
    const outcome = await applyWebhook(getAdminDb(), event, now);
    if (outcome === 'unknown-user') console.warn('billing webhook: no user for event', event.id);
    return Response.json({ outcome });
  } catch (e) {
    if (e instanceof WebhookError) return Response.json({ error: e.message }, { status: 400 });
    console.error('billing webhook failed', e);
    return Response.json({ error: 'internal' }, { status: 500 }); // the provider retries
  }
}
