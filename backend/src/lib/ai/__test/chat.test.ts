import { describe, it, expect, vi } from 'vitest';
import { AiError, assertModelHostAllowed, chatCompletion } from '../chat';

const json = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

const noCheck = () => Promise.resolve();
const REQ = { baseUrl: 'https://api.groq.com/openai/v1/', apiKey: 'k', model: 'm', messages: [{ role: 'user' as const, content: 'hej' }] };

describe('chatCompletion', () => {
  it('woła /chat/completions z Bearer i zwraca tekst + zużycie', async () => {
    const f = json(200, { choices: [{ message: { content: ' Truskawki dojrzały. ' } }], usage: { prompt_tokens: 5, completion_tokens: 3 } });
    const r = await chatCompletion(REQ, f as unknown as typeof fetch, noCheck);
    expect(r).toEqual({ text: 'Truskawki dojrzały.', promptTokens: 5, completionTokens: 3 });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer k' });
  });

  it('bez klucza (np. Ollama) — bez nagłówka Authorization', async () => {
    const f = json(200, { choices: [{ message: { content: 'ok' } }] });
    await chatCompletion({ ...REQ, apiKey: null }, f as unknown as typeof fetch, noCheck);
    expect((f.mock.calls[0][1] as RequestInit).headers).not.toHaveProperty('Authorization');
  });

  it.each([
    [429, 'rate_limit'],
    [401, 'auth'],
    [500, 'http'],
  ])('HTTP %i → AiError %s', async (status, kind) => {
    const f = json(status, { error: { message: 'nope' } });
    await expect(chatCompletion(REQ, f as unknown as typeof fetch, noCheck)).rejects.toMatchObject({ kind });
  });

  it('pusta odpowiedź → empty; błąd sieci → network', async () => {
    await expect(chatCompletion(REQ, json(200, { choices: [] }) as unknown as typeof fetch, noCheck)).rejects.toBeInstanceOf(AiError);
    const down = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(chatCompletion(REQ, down as unknown as typeof fetch, noCheck)).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('assertModelHostAllowed (SSRF)', () => {
  const resolveTo = (address: string) => (() => Promise.resolve([{ address, family: address.includes(':') ? 6 : 4 }])) as never;

  it('localhost (Ollama) wolno; adresy wewnętrzne i metadane chmury — nie', async () => {
    await expect(assertModelHostAllowed('http://localhost:11434/v1')).resolves.toBeUndefined();
    await expect(assertModelHostAllowed('https://169.254.169.254/v1')).rejects.toMatchObject({ kind: 'http' });
    await expect(assertModelHostAllowed('https://[::ffff:10.0.0.1]/v1')).rejects.toMatchObject({ kind: 'http' });
    await expect(assertModelHostAllowed('https://intranet.example/v1', resolveTo('10.1.2.3'))).rejects.toMatchObject({ kind: 'http' });
    await expect(assertModelHostAllowed('https://api.groq.com/openai/v1', resolveTo('104.18.2.161'))).resolves.toBeUndefined();
  });

  it('nie podąża za przekierowaniami (redirect: error)', async () => {
    const f = json(200, { choices: [{ message: { content: 'ok' } }] });
    await chatCompletion(REQ, f as unknown as typeof fetch, noCheck);
    expect((f.mock.calls[0][1] as RequestInit).redirect).toBe('error');
  });
});
