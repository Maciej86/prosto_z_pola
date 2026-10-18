import type { AiProvider } from '../../../../types/models';

/**
 * Podpowiedzi dla dostawców zgodnych z API OpenAI — wypełniają formularz.
 * Nazwy modeli to PRZYKŁADY: dostawcy zmieniają listy, więc sprawdź aktualną w konsoli.
 * `free` = dostawca ma darmowy plan z limitami (warunki i limity mogą się zmienić).
 */
export interface AiPreset {
  baseUrl: string;
  model: string;
  keyRequired: boolean;
  consoleUrl: string | null;
  free: boolean;
}

export const AI_PROVIDERS: AiProvider[] = ['groq', 'cloudflare', 'gemini', 'openrouter', 'ollama', 'anthropic', 'custom'];

export const AI_PRESETS: Record<AiProvider, AiPreset> = {
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    keyRequired: true,
    consoleUrl: 'https://console.groq.com/keys',
    free: true,
  },
  cloudflare: {
    baseUrl: 'https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/ai/v1',
    model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    keyRequired: true,
    consoleUrl: 'https://dash.cloudflare.com/profile/api-tokens',
    free: true,
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    keyRequired: true,
    consoleUrl: 'https://aistudio.google.com/apikey',
    free: true,
  },
  openrouter: {
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    keyRequired: true,
    consoleUrl: 'https://openrouter.ai/keys',
    free: true,
  },
  ollama: {
    baseUrl: 'http://localhost:11434/v1',
    model: 'llama3.1',
    keyRequired: false,
    consoleUrl: 'https://ollama.com/download',
    free: true,
  },
  anthropic: {
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-haiku-5-5',
    keyRequired: true,
    consoleUrl: 'https://console.anthropic.com/settings/keys',
    free: false,
  },
  custom: { baseUrl: '', model: '', keyRequired: false, consoleUrl: null, free: false },
};

/** Cloudflare: w adresie trzeba podmienić identyfikator konta. */
export const hasPlaceholder = (baseUrl: string): boolean => baseUrl.includes('<ACCOUNT_ID>');
