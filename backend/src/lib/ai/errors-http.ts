import { fail, type ApiEnvelope } from '../response.js';
import { SecretsKeyMissingError } from '../secrets.js';
import { AllAiModelsFailedError, NoAiModelsError } from './generate.js';

/**
 * Tłumaczy błędy modułu AI na odpowiedź HTTP z kluczem i18n. Zwraca null dla błędów
 * nieznanych (trasa loguje je i zwraca 500).
 */
export const aiErrorResponse = (err: unknown): { status: number; body: ApiEnvelope<unknown> } | null => {
  if (err instanceof SecretsKeyMissingError) return { status: 400, body: fail('api.ai.secretsKeyMissing') };
  if (err instanceof NoAiModelsError) return { status: 409, body: fail('api.ai.noModels') };
  if (err instanceof AllAiModelsFailedError) {
    return { status: 502, body: fail('api.ai.allFailed', { attempts: err.attempts }) };
  }
  return null;
};
