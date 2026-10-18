import { AiError, chatCompletion, type ChatMessage, type ChatResult } from './chat.js';
import {
  list_runtime_models,
  record_ai_usage,
  type AiModelRuntime,
  type UsageEntry,
} from '../../query/ai/ai_models.js';

// Generowanie tekstu z KOLEJKĄ modeli: próbujemy po kolei wg priorytetu; przy błędzie
// (limit darmowy, awaria, timeout, pusta odpowiedź) przechodzimy do następnego.
// Każda próba trafia do ai_usage_log — w panelu widać, ile zostało z darmowych limitów.

export type AiPurpose = 'post' | 'reply' | 'radar' | 'test';

export interface GenerateRequest {
  purpose: AiPurpose;
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
}

export interface GenerateResult {
  text: string;
  modelId: number;
  modelLabel: string;
}

/** Brak włączonych modeli — admin musi coś dodać w „Modele AI”. */
export class NoAiModelsError extends Error {
  constructor() {
    super('Brak włączonych modeli AI');
    this.name = 'NoAiModelsError';
  }
}

/** Wszystkie modele zawiodły — `attempts` mówi dlaczego (do komunikatu w panelu). */
export class AllAiModelsFailedError extends Error {
  constructor(readonly attempts: { label: string; error: string }[]) {
    super(`Wszystkie modele zawiodły: ${attempts.map((a) => `${a.label}: ${a.error}`).join('; ')}`);
    this.name = 'AllAiModelsFailedError';
  }
}

type CallFn = (model: AiModelRuntime, req: GenerateRequest) => Promise<ChatResult>;
type RecordFn = (entry: UsageEntry) => Promise<void>;

const defaultCall: CallFn = (model, req) =>
  chatCompletion({
    baseUrl: model.baseUrl,
    apiKey: model.apiKey,
    model: model.model,
    messages: req.messages,
    maxTokens: req.maxTokens,
    temperature: req.temperature,
  });

/** Czysta pętla „po kolei aż się uda” — wstrzykiwane zależności ułatwiają testy. */
export const generateWithModels = async (
  models: AiModelRuntime[],
  req: GenerateRequest,
  call: CallFn = defaultCall,
  record: RecordFn = record_ai_usage,
  now: () => number = Date.now,
): Promise<GenerateResult> => {
  if (models.length === 0) throw new NoAiModelsError();
  const attempts: { label: string; error: string }[] = [];
  for (const model of models) {
    const started = now();
    try {
      if (model.keyError) throw new AiError('auth', 'Nie da się odczytać klucza API (zmieniony SECRETS_KEY?) — wpisz klucz ponownie');
      const res = await call(model, req);
      await record({
        modelId: model.id,
        purpose: req.purpose,
        ok: true,
        latencyMs: now() - started,
        promptTokens: res.promptTokens,
        completionTokens: res.completionTokens,
      });
      return { text: res.text, modelId: model.id, modelLabel: model.label };
    } catch (err) {
      const error = err instanceof AiError ? `${err.kind}: ${err.message}` : (err as Error).message;
      attempts.push({ label: model.label, error });
      await record({ modelId: model.id, purpose: req.purpose, ok: false, latencyMs: now() - started, error });
    }
  }
  throw new AllAiModelsFailedError(attempts);
};

/** Generuje tekst włączonymi modelami z bazy (kolejność wg priorytetu). */
export const generateText = async (req: GenerateRequest): Promise<GenerateResult> =>
  generateWithModels(await list_runtime_models(), req);
