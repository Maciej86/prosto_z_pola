import { describe, it, expect, afterAll } from 'vitest';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../../db/pool';
import {
  create_ai_model,
  delete_ai_model,
  get_ai_model_for_edit,
  list_ai_models,
  list_runtime_models,
  record_ai_usage,
  reorder_ai_models,
  update_ai_model,
} from '../ai_models';

const TAG = `test-${Date.now()}`;
const ids: number[] = [];

afterAll(async () => {
  for (const id of ids) await delete_ai_model(id);
});

describe('ai_models', () => {
  it('klucz zapisany zaszyfrowany, w panelu tylko końcówka, w runtime odszyfrowany', async () => {
    const id = await create_ai_model({
      label: `${TAG}-groq`, provider: 'groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama', apiKey: 'gsk_secret1234',
      enabled: false,
    });
    ids.push(id);
    const [[row]] = await pool.query<RowDataPacket[]>('SELECT api_key_enc FROM ai_models WHERE id = :id', { id });
    expect(row.api_key_enc).not.toContain('gsk_secret1234');

    const pub = (await list_ai_models()).find((m) => m.id === id)!;
    expect(pub.keyLast4).toBe('1234');
    expect(JSON.stringify(pub)).not.toContain('gsk_secret');

    expect((await get_ai_model_for_edit(id))?.apiKey).toBe('gsk_secret1234');
  });

  it('kolejność prób wg priorytetu, wyłączony model nie trafia do runtime', async () => {
    const a = await create_ai_model({ label: `${TAG}-a`, provider: 'custom', baseUrl: 'https://a.example', model: 'a' });
    const b = await create_ai_model({ label: `${TAG}-b`, provider: 'ollama', baseUrl: 'http://localhost:11434/v1', model: 'b' });
    ids.push(a, b);
    await reorder_ai_models([b, a]);
    const order = (await list_runtime_models()).map((m) => m.id).filter((id) => id === a || id === b);
    expect(order).toEqual([b, a]);

    await update_ai_model(b, { enabled: false });
    expect((await list_runtime_models()).some((m) => m.id === b)).toBe(false);
  });

  it('zużycie dzisiaj i ostatni błąd/sukces', async () => {
    const id = await create_ai_model({ label: `${TAG}-u`, provider: 'custom', baseUrl: 'https://u.example', model: 'u', enabled: false });
    ids.push(id);
    await record_ai_usage({ modelId: id, purpose: 'test', ok: true, latencyMs: 120, promptTokens: 10, completionTokens: 5 });
    await record_ai_usage({ modelId: id, purpose: 'test', ok: false, latencyMs: 50, error: 'rate_limit: limit' });
    const m = (await list_ai_models()).find((x) => x.id === id)!;
    expect(m.usageToday).toEqual({ ok: 1, failed: 1, tokens: 15 });
    expect(m.lastError).toBe('rate_limit: limit');
    expect(m.lastOkAt).not.toBeNull();
  });

  it('zmiana serwera bez nowego klucza usuwa stary klucz; ten sam serwer — klucz zostaje', async () => {
    const id = await create_ai_model({
      label: `${TAG}-move`, provider: 'groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'm', apiKey: 'gsk_move9999', enabled: false,
    });
    ids.push(id);
    expect(await update_ai_model(id, { baseUrl: 'https://api.groq.com/openai/v1/' })).toBe('updated');
    expect((await get_ai_model_for_edit(id))?.apiKey).toBe('gsk_move9999');

    expect(await update_ai_model(id, { baseUrl: 'https://openrouter.ai/api/v1' })).toBe('updatedKeyCleared');
    expect((await get_ai_model_for_edit(id))?.apiKey).toBeNull();

    expect(await update_ai_model(id, { baseUrl: 'https://api.groq.com/openai/v1', apiKey: 'gsk_new0000' })).toBe('updated');
    expect((await get_ai_model_for_edit(id))?.apiKey).toBe('gsk_new0000');
    expect(await update_ai_model(999_999_999, { label: 'x' })).toBe('notFound');
  });
});
