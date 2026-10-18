import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { env } from '../../config/env.js';
import { decryptSecret, encryptSecret, last4 } from '../../lib/secrets.js';
import type { AiModelCreateInput, AiModelUpdateInput } from '../../config/schemas.js';

export type AiProvider = 'groq' | 'cloudflare' | 'gemini' | 'openrouter' | 'ollama' | 'anthropic' | 'custom';

/** Model widziany w panelu — BEZ klucza (tylko ostatnie 4 znaki). */
export interface AiModelPublic {
  id: number;
  label: string;
  provider: AiProvider;
  baseUrl: string;
  model: string;
  keyLast4: string | null;
  priority: number;
  enabled: boolean;
  lastOkAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  usageToday: { ok: number; failed: number; tokens: number };
}

/** Model do wywołania — z odszyfrowanym kluczem. Nigdy nie opuszcza backendu. */
export interface AiModelRuntime {
  id: number;
  label: string;
  baseUrl: string;
  model: string;
  apiKey: string | null;
  /** Klucza nie da się odszyfrować (np. zmieniony SECRETS_KEY) — model zostanie pominięty. */
  keyError?: boolean;
}

interface ModelRow extends RowDataPacket {
  id: number;
  label: string;
  provider: AiProvider;
  base_url: string;
  model: string;
  api_key_enc: string | null;
  api_key_last4: string | null;
  priority: number;
  enabled: number;
  last_ok_at: Date | null;
  last_error: string | null;
  last_error_at: Date | null;
  ok_today: number | null;
  failed_today: number | null;
  tokens_today: number | null;
}

const iso = (d: Date | null): string | null => (d ? new Date(d).toISOString() : null);

/** Lista modeli wg priorytetu, z dzisiejszym zużyciem (do pilnowania darmowych limitów). */
export const list_ai_models = async (): Promise<AiModelPublic[]> => {
  const [rows] = await pool.query<ModelRow[]>(
    `SELECT m.*,
            SUM(u.ok = 1) AS ok_today,
            SUM(u.ok = 0) AS failed_today,
            SUM(COALESCE(u.prompt_tokens, 0) + COALESCE(u.completion_tokens, 0)) AS tokens_today
     FROM ai_models m
     LEFT JOIN ai_usage_log u ON u.model_id = m.id AND u.created_at >= CURDATE()
     GROUP BY m.id
     ORDER BY m.priority, m.id`,
  );
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    provider: r.provider,
    baseUrl: r.base_url,
    model: r.model,
    keyLast4: r.api_key_last4,
    priority: r.priority,
    enabled: r.enabled === 1,
    lastOkAt: iso(r.last_ok_at),
    lastError: r.last_error,
    lastErrorAt: iso(r.last_error_at),
    usageToday: {
      ok: Number(r.ok_today ?? 0),
      failed: Number(r.failed_today ?? 0),
      tokens: Number(r.tokens_today ?? 0),
    },
  }));
};

const encryptKey = (apiKey: string | undefined): { enc: string | null; last4: string | null } =>
  apiKey ? { enc: encryptSecret(apiKey, env.secretsKey), last4: last4(apiKey) } : { enc: null, last4: null };

/** Dodaje model na KOŃCU kolejki (największy priorytet + 10). */
export const create_ai_model = async (input: AiModelCreateInput): Promise<number> => {
  const key = encryptKey(input.apiKey);
  const [res] = await pool.execute<ResultSetHeader>(
    `INSERT INTO ai_models (label, provider, base_url, model, api_key_enc, api_key_last4, enabled, priority)
     SELECT :label, :provider, :baseUrl, :model, :enc, :last4, :enabled, COALESCE(MAX(priority), 0) + 10 FROM ai_models`,
    {
      label: input.label,
      provider: input.provider,
      baseUrl: input.baseUrl,
      model: input.model,
      enc: key.enc,
      last4: key.last4,
      enabled: input.enabled === false ? 0 : 1,
    },
  );
  return res.insertId;
};

/** Czy dwa adresy API wskazują inny serwer (protokół + host + port). */
export const originChanged = (a: string, b: string): boolean => {
  try {
    return new URL(a).origin !== new URL(b).origin;
  } catch {
    return true;
  }
};

export type UpdateAiModelResult = 'notFound' | 'updated' | 'updatedKeyCleared';

/**
 * Edycja. Klucz zmienia się, gdy przyszedł nowy (`apiKey`) albo `clearKey`.
 * BEZPIECZNIK: zmiana adresu na INNY serwer bez podania klucza usuwa zapisany klucz —
 * inaczej klucz jednego dostawcy (np. Groq) poleciałby do innego (np. OpenRouter).
 */
export const update_ai_model = async (id: number, input: AiModelUpdateInput): Promise<UpdateAiModelResult> => {
  const [[existing]] = await pool.query<ModelRow[]>('SELECT base_url, api_key_enc FROM ai_models WHERE id = :id', { id });
  if (!existing) return 'notFound';
  const movedWithoutKey =
    input.baseUrl !== undefined && !input.apiKey && existing.api_key_enc !== null && originChanged(existing.base_url, input.baseUrl);

  const sets: string[] = [];
  const params: Record<string, string | number | null> = { id };
  if (input.label !== undefined) { sets.push('label = :label'); params.label = input.label; }
  if (input.provider !== undefined) { sets.push('provider = :provider'); params.provider = input.provider; }
  if (input.baseUrl !== undefined) { sets.push('base_url = :baseUrl'); params.baseUrl = input.baseUrl; }
  if (input.model !== undefined) { sets.push('model = :model'); params.model = input.model; }
  if (input.enabled !== undefined) { sets.push('enabled = :enabled'); params.enabled = input.enabled ? 1 : 0; }
  if (input.apiKey) {
    const key = encryptKey(input.apiKey);
    sets.push('api_key_enc = :enc', 'api_key_last4 = :last4');
    params.enc = key.enc;
    params.last4 = key.last4;
  } else if (input.clearKey || movedWithoutKey) {
    sets.push('api_key_enc = NULL', 'api_key_last4 = NULL');
  }
  if (sets.length > 0) await pool.execute<ResultSetHeader>(`UPDATE ai_models SET ${sets.join(', ')} WHERE id = :id`, params);
  return movedWithoutKey ? 'updatedKeyCleared' : 'updated';
};

/** Model do formularza edycji — Z KLUCZEM w jawnej postaci (decyzja autora: pole klucza jawne). */
export const get_ai_model_for_edit = async (id: number): Promise<(AiModelPublic & { apiKey: string | null }) | null> => {
  const model = (await list_ai_models()).find((m) => m.id === id);
  if (!model) return null;
  const runtime = await get_runtime_model(id);
  return { ...model, apiKey: runtime?.apiKey ?? null };
};

export const delete_ai_model = async (id: number): Promise<boolean> => {
  const [res] = await pool.execute<ResultSetHeader>('DELETE FROM ai_models WHERE id = :id', { id });
  return res.affectedRows > 0;
};

/** Nowa kolejność: priorytet = pozycja × 10 (modele spoza listy zostają za nimi). */
export const reorder_ai_models = async (ids: number[]): Promise<void> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const [i, id] of ids.entries()) {
      await conn.execute('UPDATE ai_models SET priority = :p WHERE id = :id', { p: (i + 1) * 10, id });
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

const toRuntime = (r: ModelRow): AiModelRuntime => {
  const base = { id: r.id, label: r.label, baseUrl: r.base_url, model: r.model };
  if (!r.api_key_enc) return { ...base, apiKey: null };
  try {
    return { ...base, apiKey: decryptSecret(r.api_key_enc, env.secretsKey) };
  } catch {
    return { ...base, apiKey: null, keyError: true };
  }
};

/** Włączone modele w kolejności prób — z odszyfrowanymi kluczami (tylko do wywołań). */
export const list_runtime_models = async (): Promise<AiModelRuntime[]> => {
  const [rows] = await pool.query<ModelRow[]>(
    'SELECT * FROM ai_models WHERE enabled = 1 ORDER BY priority, id',
  );
  return rows.map(toRuntime);
};

/** Jeden model (także wyłączony) — do przycisku „Testuj”. */
export const get_runtime_model = async (id: number): Promise<AiModelRuntime | null> => {
  const [rows] = await pool.query<ModelRow[]>('SELECT * FROM ai_models WHERE id = :id', { id });
  return rows[0] ? toRuntime(rows[0]) : null;
};

export interface UsageEntry {
  modelId: number;
  purpose: string;
  ok: boolean;
  latencyMs: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  error?: string | null;
}

/** Zapisuje próbę w logu i aktualizuje „ostatni sukces / ostatni błąd” modelu. */
export const record_ai_usage = async (u: UsageEntry): Promise<void> => {
  await pool.execute(
    `INSERT INTO ai_usage_log (model_id, purpose, ok, latency_ms, prompt_tokens, completion_tokens, error)
     VALUES (:modelId, :purpose, :ok, :latency, :pt, :ct, :error)`,
    {
      modelId: u.modelId,
      purpose: u.purpose,
      ok: u.ok ? 1 : 0,
      latency: Math.max(0, Math.round(u.latencyMs)),
      pt: u.promptTokens ?? null,
      ct: u.completionTokens ?? null,
      error: u.error ? u.error.slice(0, 255) : null,
    },
  );
  if (u.ok) {
    await pool.execute('UPDATE ai_models SET last_ok_at = NOW() WHERE id = :id', { id: u.modelId });
  } else {
    await pool.execute('UPDATE ai_models SET last_error = :e, last_error_at = NOW() WHERE id = :id', {
      id: u.modelId,
      e: (u.error ?? 'błąd').slice(0, 255),
    });
  }
};
