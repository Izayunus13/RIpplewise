import { afterEach, expect, test, vi } from 'vitest';
import { geminiProvider, LlmUnavailable, webSearch, type ReplyArgs } from './provider';

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const args = (runTool: ReplyArgs['runTool']): ReplyArgs => ({
  system: 'sys',
  context: 'ctx',
  history: [{ role: 'assistant', text: 'hi' }],
  message: 'q',
  tools: [{ name: 'getBalance', description: 'd', input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false } }],
  runTool,
});

afterEach(() => vi.unstubAllGlobals());

test('gemini: runs the tool, sends the result back, returns the text with summed usage', async () => {
  const call = { role: 'model', parts: [{ functionCall: { id: 'c1', name: 'getBalance', args: {} }, thoughtSignature: 'sig' }] };
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(ok({ candidates: [{ content: call }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2 } }))
    .mockResolvedValueOnce(ok({ candidates: [{ content: { role: 'model', parts: [{ text: 'Rp 1' }] } }], usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 3 }, modelVersion: 'm-1' }));
  vi.stubGlobal('fetch', fetchMock);
  const runTool = vi.fn().mockResolvedValue({ formatted: 'Rp 1' });

  const r = await geminiProvider('k', 'm').reply(args(runTool));

  expect(r).toEqual({ text: 'Rp 1', model: 'm-1', usage: { input: 30, output: 5, cacheRead: 0, cacheWrite: 0 } });
  expect(runTool).toHaveBeenCalledWith('getBalance', {});
  const second = JSON.parse(fetchMock.mock.calls[1][1].body);
  expect(second.contents[0]).toEqual({ role: 'model', parts: [{ text: 'hi' }] });
  expect(second.contents[2]).toEqual(call); // thought signature preserved
  expect(second.contents[3].parts[0].functionResponse).toEqual({ id: 'c1', name: 'getBalance', response: { result: { formatted: 'Rp 1' } } });
});

test('gemini: HTTP errors become LlmUnavailable (template fallback)', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 503 })));
  await expect(geminiProvider('k', 'm').reply(args(vi.fn()))).rejects.toThrow(new LlmUnavailable('api-503'));
});

test('webSearch: grounded answer with its sources; null without a Gemini key', async () => {
  vi.stubEnv('GEMINI_API_KEY', '');
  expect(await webSearch('q')).toBeNull();
  vi.stubEnv('GEMINI_API_KEY', 'k');
  const fetchMock = vi.fn().mockResolvedValue(
    ok({
      candidates: [
        {
          content: { role: 'model', parts: [{ text: 'thinking', thought: true }, { text: 'Emas Rp2.000.000/gram.' }] },
          groundingMetadata: { groundingChunks: [{ web: { title: 'antam.com', uri: 'https://x' } }, {}] },
        },
      ],
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  expect(await webSearch('harga emas')).toEqual({ answer: 'Emas Rp2.000.000/gram.', sources: [{ title: 'antam.com', url: 'https://x' }] });
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).tools).toEqual([{ google_search: {} }]);
  vi.unstubAllEnvs();
});
