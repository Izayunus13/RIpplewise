import 'server-only';
import Anthropic from '@anthropic-ai/sdk';

// The one seam to the LLM (ADR-006). Swap providers by adding another factory here; callers only see LlmProvider.
export interface ToolSpec {
  name: string;
  description: string;
  input_schema: { type: 'object'; properties: Record<string, unknown>; required: string[]; additionalProperties: false };
}

export interface LlmTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface ReplyArgs {
  system: string; // stable → cached
  context: string; // per-request facts, sent with the user turn
  history: LlmTurn[];
  message: string;
  tools: ToolSpec[];
  runTool: (name: string, input: unknown) => Promise<unknown>;
  signal?: AbortSignal;
}

export interface LlmUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export interface LlmReply {
  text: string;
  model: string; // the model that actually answered (a server-side fallback may differ from the requested one)
  usage: LlmUsage; // summed over every tool round
}

export interface LlmProvider {
  reply(args: ReplyArgs): Promise<LlmReply>;
}

export class LlmUnavailable extends Error {}

const MAX_STEPS = 4; // tool rounds per question; Plip's questions need 1–2

// Gemini wins when both keys are set; AI_MODEL overrides the chosen provider's default model.
export function getProvider(): LlmProvider | null {
  const model = process.env.AI_MODEL;
  if (process.env.GEMINI_API_KEY) return geminiProvider(process.env.GEMINI_API_KEY, model || 'gemini-3.5-flash-lite');
  if (process.env.ANTHROPIC_API_KEY) return anthropicProvider(new Anthropic({ timeout: 20_000, maxRetries: 1 }), model || 'claude-opus-5-5');
  return null;
}

// Gemini Developer API over plain fetch (REST generateContent), so no extra SDK.
type GeminiPart = { text?: string; thought?: boolean; functionCall?: { id?: string; name: string; args?: unknown }; functionResponse?: unknown };
type GeminiContent = { role: 'user' | 'model'; parts: GeminiPart[] };
interface GeminiResponse {
  candidates?: { content?: GeminiContent; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; cachedContentTokenCount?: number };
  modelVersion?: string;
}

export function geminiProvider(key: string, model: string): LlmProvider {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  return {
    async reply({ system, context, history, message, tools, runTool, signal }) {
      const contents: GeminiContent[] = [
        ...history.map((h): GeminiContent => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.text }] })),
        { role: 'user', parts: [{ text: context }, { text: message }] },
      ];
      const base = {
        systemInstruction: { parts: [{ text: system }] },
        tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.input_schema })) }],
      };
      const usage: LlmUsage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

      for (let step = 0; step < MAX_STEPS; step++) {
        let res: Response;
        try {
          res = await fetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({ ...base, contents }),
            signal: AbortSignal.any([AbortSignal.timeout(20_000), ...(signal ? [signal] : [])]),
          });
        } catch {
          throw new LlmUnavailable('connection');
        }
        if (res.status === 429) throw new LlmUnavailable('rate-limited');
        if (res.status === 401 || res.status === 403) throw new LlmUnavailable('auth');
        if (!res.ok) throw new LlmUnavailable(`api-${res.status}`);

        const j = (await res.json()) as GeminiResponse;
        const m = j.usageMetadata ?? {};
        usage.input += m.promptTokenCount ?? 0;
        usage.output += (m.candidatesTokenCount ?? 0) + (m.thoughtsTokenCount ?? 0);
        usage.cacheRead += m.cachedContentTokenCount ?? 0;
        const cand = j.candidates?.[0];
        if (j.promptFeedback?.blockReason || !cand?.content) throw new LlmUnavailable(cand?.finishReason ? `finish-${cand.finishReason}` : 'refusal');

        const parts = cand.content.parts ?? [];
        const calls = parts.flatMap((p) => (p.functionCall ? [p.functionCall] : []));
        if (!calls.length) {
          const text = parts
            .filter((p) => p.text && !p.thought)
            .map((p) => p.text)
            .join('\n')
            .trim();
          if (!text) throw new LlmUnavailable('empty');
          return { text, model: j.modelVersion ?? model, usage };
        }

        contents.push(cand.content); // verbatim, so thought signatures go back with the calls
        const results = await Promise.all(
          calls.map(async (c): Promise<GeminiPart> => {
            try {
              return { functionResponse: { id: c.id, name: c.name, response: { result: await runTool(c.name, c.args ?? {}) } } };
            } catch (e) {
              return { functionResponse: { id: c.id, name: c.name, response: { error: e instanceof Error ? e.message : 'tool failed' } } };
            }
          }),
        );
        contents.push({ role: 'user', parts: results });
      }
      throw new LlmUnavailable('tool-loop-limit');
    },
  };
}

export interface WebResult {
  answer: string;
  sources: { title: string; url: string }[];
}

/**
 * Google Search grounding for general questions (prices, news, how-tos). A separate request with only the built-in
 * search tool, so it works next to the engine tools whichever provider answers. Null when no Gemini key is set.
 */
export async function webSearch(query: string, signal?: AbortSignal): Promise<WebResult | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const model = process.env.AI_SEARCH_MODEL || 'gemini-3.5-flash-lite';
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Search Google and answer the question with up-to-date facts: short, specific, with dates where they matter. Plain text.' }] },
        contents: [{ role: 'user', parts: [{ text: query }] }],
        tools: [{ google_search: {} }],
      }),
      signal: AbortSignal.any([AbortSignal.timeout(15_000), ...(signal ? [signal] : [])]),
    });
  } catch {
    throw new Error('search unavailable');
  }
  if (!res.ok) throw new Error(`search failed (${res.status})`);
  const j = (await res.json()) as GeminiResponse & {
    candidates?: { groundingMetadata?: { groundingChunks?: { web?: { title?: string; uri?: string } }[] } }[];
  };
  const cand = j.candidates?.[0];
  const answer = (cand?.content?.parts ?? [])
    .filter((p) => p.text && !p.thought)
    .map((p) => p.text)
    .join('\n')
    .trim();
  if (!answer) throw new Error('no search result');
  const sources = (cand?.groundingMetadata?.groundingChunks ?? [])
    .flatMap((c) => (c.web?.uri ? [{ title: c.web.title ?? '', url: c.web.uri }] : []))
    .slice(0, 3);
  return { answer, sources };
}

function anthropicProvider(client: Anthropic, model: string): LlmProvider {
  return {
    async reply({ system, context, history, message, tools, runTool, signal }) {
      const messages: Anthropic.Beta.BetaMessageParam[] = [
        ...history.map((h) => ({ role: h.role, content: h.text })),
        { role: 'user', content: [{ type: 'text', text: context }, { type: 'text', text: message }] },
      ];
      const usage: LlmUsage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

      for (let step = 0; step < MAX_STEPS; step++) {
        let res: Anthropic.Beta.BetaMessage;
        try {
          res = await client.beta.messages.create(
            {
              model,
              max_tokens: 16000,
              betas: ['server-side-fallback-2026-07-01'],
              fallbacks: 'default', // a policy decline is retried server-side on a fallback model
              output_config: { effort: 'low' }, // short chat answers; thinking stays adaptive
              cache_control: { type: 'ephemeral' },
              system,
              tools: tools.map((t) => ({ ...t, strict: true })),
              messages,
            },
            { signal },
          );
        } catch (err) {
          if (err instanceof Anthropic.RateLimitError) throw new LlmUnavailable('rate-limited');
          if (err instanceof Anthropic.AuthenticationError) throw new LlmUnavailable('auth');
          if (err instanceof Anthropic.APIConnectionError) throw new LlmUnavailable('connection');
          if (err instanceof Anthropic.APIError) throw new LlmUnavailable(`api-${err.status}`);
          throw err;
        }

        usage.input += res.usage.input_tokens;
        usage.output += res.usage.output_tokens;
        usage.cacheRead += res.usage.cache_read_input_tokens ?? 0;
        usage.cacheWrite += res.usage.cache_creation_input_tokens ?? 0;
        if (res.stop_reason === 'refusal') throw new LlmUnavailable('refusal');
        if (res.stop_reason !== 'tool_use') {
          const text = res.content
            .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
            .map((b) => b.text)
            .join('\n')
            .trim();
          if (!text) throw new LlmUnavailable('empty');
          return { text, model: res.model, usage };
        }

        messages.push({ role: 'assistant', content: res.content });
        const calls = res.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
        // All results go back in ONE user message (keeps parallel tool use working).
        const results = await Promise.all(
          calls.map(async (call): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
            try {
              return { type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(await runTool(call.name, call.input)) };
            } catch (e) {
              return { type: 'tool_result', tool_use_id: call.id, is_error: true, content: e instanceof Error ? e.message : 'tool failed' };
            }
          }),
        );
        messages.push({ role: 'user', content: results });
      }
      throw new LlmUnavailable('tool-loop-limit');
    },
  };
}
