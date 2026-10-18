import { describe, it, expect, vi } from 'vitest';
import { AiError, chatCompletion } from '../chat';

const json = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

const REQ = { baseUrl: 'https://api.groq.com/openai/v1/', apiKey: 'k', model: 'm', messages: [{ role: 'user' as const, content: 'hej' }] };

describe('chatCompletion', () => {
  it('woła /chat/completions z Bearer i zwraca tekst + zużycie', async () => {
    const f = json(200, { choices: [{ message: { content: ' Truskawki dojrzały. ' } }], usage: { prompt_tokens: 5, completion_tokens: 3 } });
    const r = await chatCompletion(REQ, f as unknown as typeof fetch);
    expect(r).toEqual({ text: 'Truskawki dojrzały.', promptTokens: 5, completionTokens: 3 });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer k' });
  });

  it('bez klucza (np. Ollama) — bez nagłówka Authorization', async () => {
    const f = json(200, { choices: [{ message: { content: 'ok' } }] });
    await chatCompletion({ ...REQ, apiKey: null }, f as unknown as typeof fetch);
    expect((f.mock.calls[0][1] as RequestInit).headers).not.toHaveProperty('Authorization');
  });

  it.each([
    [429, 'rate_limit'],
    [401, 'auth'],
    [500, 'http'],
  ])('HTTP %i → AiError %s', async (status, kind) => {
    const f = json(status, { error: { message: 'nope' } });
    await expect(chatCompletion(REQ, f as unknown as typeof fetch)).rejects.toMatchObject({ kind });
  });

  it('pusta odpowiedź → empty; błąd sieci → network', async () => {
    await expect(chatCompletion(REQ, json(200, { choices: [] }) as unknown as typeof fetch)).rejects.toBeInstanceOf(AiError);
    const down = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(chatCompletion(REQ, down as unknown as typeof fetch)).rejects.toMatchObject({ kind: 'network' });
  });
});
