import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { isPrivateIp } from '../radar/net.js';

// Klient „chat completions” zgodny z OpenAI — jeden format obsługuje Groq, Cloudflare
// Workers AI, Gemini (endpoint OpenAI), OpenRouter, lokalną Ollamę i Anthropic (warstwa
// zgodności z OpenAI). Bez SDK: zwykły fetch, żeby nie dokładać zależności.

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatRequest {
  baseUrl: string;
  apiKey: string | null;
  model: string;
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

export interface ChatResult {
  text: string;
  promptTokens: number | null;
  completionTokens: number | null;
}

/** Rodzaj błędu — decyduje o komunikacie w panelu (np. „limit darmowy wyczerpany”). */
export type AiErrorKind = 'rate_limit' | 'auth' | 'timeout' | 'http' | 'network' | 'empty';

export class AiError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'AiError';
  }
}

interface CompletionResponse {
  choices?: { message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string } | string;
}

const errorMessage = (body: CompletionResponse | null, fallback: string): string => {
  const e = body?.error;
  const msg = typeof e === 'string' ? e : e?.message;
  return (msg || fallback).slice(0, 200);
};

/** Jawnie dozwolony serwer lokalny (Ollama na tym komputerze) — jedyny wyjątek od blokady adresów wewnętrznych. */
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]', '::1'];

/**
 * Blokada SSRF dla adresów modeli: poza jawnym localhost dopuszczamy tylko serwery publiczne
 * (np. nie 169.254.169.254 — metadane chmury, nie 10.x — sieć wewnętrzna).
 */
export const assertModelHostAllowed = async (baseUrl: string, resolve = lookup): Promise<void> => {
  const host = new URL(baseUrl).hostname;
  if (LOCAL_HOSTS.includes(host)) return;
  const bare = host.replace(/^\[|\]$/g, '');
  const addresses = isIP(bare) ? [bare] : (await resolve(bare, { all: true }).catch(() => [])).map((a) => a.address);
  if (addresses.length === 0) throw new AiError('network', 'Nie można znaleźć serwera dostawcy');
  if (addresses.some(isPrivateIp)) throw new AiError('http', 'Adres wewnętrzny jest niedozwolony (poza localhost)');
};

/** Wysyła jedno zapytanie i zwraca tekst odpowiedzi albo rzuca AiError. */
export const chatCompletion = async (
  req: ChatRequest,
  fetchFn: typeof fetch = fetch,
  checkHost: (baseUrl: string) => Promise<void> = assertModelHostAllowed,
): Promise<ChatResult> => {
  const url = `${req.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  await checkHost(req.baseUrl);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (req.apiKey) headers.Authorization = `Bearer ${req.apiKey}`;

  let res: Response;
  try {
    res = await fetchFn(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: req.model,
        messages: req.messages,
        max_tokens: req.maxTokens ?? 800,
        temperature: req.temperature ?? 0.7,
      }),
      signal: AbortSignal.timeout(req.timeoutMs ?? 30_000),
      // Bez podążania za przekierowaniami: 307 na adres wewnętrzny ominąłby blokadę wyżej
      // (a klucz API poleciałby pod inny adres).
      redirect: 'error',
    });
  } catch (err) {
    const name = (err as { name?: string }).name;
    if (name === 'TimeoutError' || name === 'AbortError') throw new AiError('timeout', 'Przekroczony czas odpowiedzi');
    throw new AiError('network', 'Brak połączenia z dostawcą');
  }

  const body = (await res.json().catch(() => null)) as CompletionResponse | null;
  if (!res.ok) {
    const msg = errorMessage(body, `HTTP ${res.status}`);
    if (res.status === 429) throw new AiError('rate_limit', msg, res.status);
    if (res.status === 401 || res.status === 403) throw new AiError('auth', msg, res.status);
    throw new AiError('http', msg, res.status);
  }

  const text = body?.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) throw new AiError('empty', 'Pusta odpowiedź modelu');
  return {
    text,
    promptTokens: body?.usage?.prompt_tokens ?? null,
    completionTokens: body?.usage?.completion_tokens ?? null,
  };
};
