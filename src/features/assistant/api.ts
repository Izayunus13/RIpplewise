import { authHeaders } from '@/lib/data';

export type ChatReply = { text: string; source: 'llm' | 'template'; goalRefs?: Record<string, string> };

/** Typed failure: `kind` drives the UI message; `fallback` = render a template line client-side. */
export class ChatError extends Error {
  constructor(
    readonly kind: 'unauthorized' | 'rate-limited' | 'too-long' | 'offline' | 'unavailable',
    readonly retryAfter?: number,
  ) {
    super(kind);
  }
  get fallback() {
    return this.kind === 'offline' || this.kind === 'unavailable';
  }
}

export const MAX_MESSAGE = 500;

/** POST /api/ai/chat (Firebase ID token + App Check). The server already falls back to the template bank itself. */
export async function sendChat(body: { message: string; locale: string }): Promise<ChatReply> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) throw new ChatError('offline');
  let res: Response;
  try {
    res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45_000), // a web search adds a round trip
    });
  } catch {
    throw new ChatError(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'unavailable');
  }
  if (res.status === 401) throw new ChatError('unauthorized');
  if (res.status === 429) {
    const retry = Number((await res.json().catch(() => ({})))?.retryAfter);
    throw new ChatError('rate-limited', Number.isFinite(retry) ? retry : undefined);
  }
  if (res.status === 400) throw new ChatError('too-long');
  if (!res.ok) throw new ChatError('unavailable');
  const data = (await res.json().catch(() => null)) as ChatReply | null;
  if (!data || typeof data.text !== 'string') throw new ChatError('unavailable');
  return data;
}
