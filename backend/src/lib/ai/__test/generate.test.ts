import { describe, it, expect, vi } from 'vitest';
import { AiError } from '../chat';
import { AllAiModelsFailedError, generateWithModels, NoAiModelsError } from '../generate';
import type { AiModelRuntime } from '../../../query/ai/ai_models';

const model = (id: number, extra: Partial<AiModelRuntime> = {}): AiModelRuntime => ({
  id, label: `M${id}`, baseUrl: 'https://x', model: 'm', apiKey: 'k', ...extra,
});
const REQ = { purpose: 'post' as const, messages: [{ role: 'user' as const, content: 'x' }] };

describe('generateWithModels', () => {
  it('przy limicie pierwszego modelu przechodzi do następnego i loguje obie próby', async () => {
    const call = vi.fn()
      .mockRejectedValueOnce(new AiError('rate_limit', 'limit'))
      .mockResolvedValueOnce({ text: 'gotowe', promptTokens: 1, completionTokens: 2 });
    const record = vi.fn().mockResolvedValue(undefined);
    const r = await generateWithModels([model(1), model(2)], REQ, call, record);
    expect(r).toEqual({ text: 'gotowe', modelId: 2, modelLabel: 'M2' });
    expect(record).toHaveBeenCalledTimes(2);
    expect(record.mock.calls[0][0]).toMatchObject({ modelId: 1, ok: false, error: 'rate_limit: limit' });
    expect(record.mock.calls[1][0]).toMatchObject({ modelId: 2, ok: true, promptTokens: 1 });
  });

  it('model z nieodczytywalnym kluczem pomija bez wywołania API', async () => {
    const call = vi.fn().mockResolvedValue({ text: 'ok', promptTokens: null, completionTokens: null });
    const r = await generateWithModels([model(1, { keyError: true }), model(2)], REQ, call, vi.fn().mockResolvedValue(undefined));
    expect(r.modelId).toBe(2);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('brak modeli → NoAiModelsError; wszystkie zawiodły → lista prób', async () => {
    await expect(generateWithModels([], REQ)).rejects.toBeInstanceOf(NoAiModelsError);
    const call = vi.fn().mockRejectedValue(new AiError('http', '500'));
    const err = await generateWithModels([model(1), model(2)], REQ, call, vi.fn().mockResolvedValue(undefined)).catch((e) => e);
    expect(err).toBeInstanceOf(AllAiModelsFailedError);
    expect((err as AllAiModelsFailedError).attempts).toHaveLength(2);
  });

  it('błąd zapisu logu nie psuje udanego generowania ani kolejki', async () => {
    const call = vi.fn().mockResolvedValue({ text: 'ok', promptTokens: null, completionTokens: null });
    const record = vi.fn().mockRejectedValue(new Error('ER_NO_REFERENCED_ROW_2'));
    const r = await generateWithModels([model(1), model(2)], REQ, call, record);
    expect(r.modelId).toBe(1);
    expect(call).toHaveBeenCalledTimes(1); // nie woła drugiego modelu

    const failing = vi.fn().mockRejectedValueOnce(new AiError('http', '500')).mockResolvedValueOnce({ text: 'z drugiego', promptTokens: null, completionTokens: null });
    const r2 = await generateWithModels([model(1), model(2)], REQ, failing, record);
    expect(r2).toMatchObject({ text: 'z drugiego', modelId: 2 });
  });
});
