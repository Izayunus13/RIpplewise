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

export function getProvider(): LlmProvider | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  return anthropicProvider(new Anthropic({ timeout: 20_000, maxRetries: 1 }), process.env.AI_MODEL || 'claude-opus-5-5');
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
