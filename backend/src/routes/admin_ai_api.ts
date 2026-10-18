import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { validationFields } from '../lib/validation.js';
import { aiModelCreateSchema, aiModelsOrderSchema, aiModelUpdateSchema } from '../config/schemas.js';
import {
  create_ai_model,
  delete_ai_model,
  get_ai_model_for_edit,
  get_runtime_model,
  list_ai_models,
  reorder_ai_models,
  update_ai_model,
} from '../query/ai/ai_models.js';
import { generateWithModels } from '../lib/ai/generate.js';
import { aiErrorResponse } from '../lib/ai/errors-http.js';

// Panel admina → „Modele AI”: dostawcy modeli językowych dla narzędzi marketingowych.
// Klucze API przychodzą tylko w żądaniach zapisu i NIGDY nie wracają do przeglądarki.
export const adminAiApi = Router();
adminAiApi.use(requireAuth, requireAdmin);

const parseId = (raw: string): number | null => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** GET /api/admin/ai/models — lista wg kolejności prób + dzisiejsze zużycie. */
adminAiApi.get('/models', async (_req, res) => {
  try {
    return res.json(ok('', await list_ai_models()));
  } catch (error) {
    logger.error('Błąd GET /admin/ai/models', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/ai/models — dodaje model na koniec kolejki. */
adminAiApi.post('/models', async (req, res) => {
  const parsed = aiModelCreateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
  try {
    const id = await create_ai_model(parsed.data);
    return res.status(201).json(ok('api.ai.created', { id }));
  } catch (error) {
    const mapped = aiErrorResponse(error);
    if (mapped) return res.status(mapped.status).json(mapped.body);
    logger.error('Błąd POST /admin/ai/models', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** PUT /api/admin/ai/models/order — nowa kolejność prób ({ ids: [...] }). */
adminAiApi.put('/models/order', async (req, res) => {
  const parsed = aiModelsOrderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
  try {
    await reorder_ai_models(parsed.data.ids);
    return res.json(ok('api.ai.reordered'));
  } catch (error) {
    logger.error('Błąd PUT /admin/ai/models/order', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/**
 * GET /api/admin/ai/models/:id — jeden model do formularza edycji, RAZEM z kluczem API
 * (jawne pole klucza w panelu). Lista modeli klucza nie zawiera.
 */
adminAiApi.get('/models/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.ai.notFound'));
  try {
    const model = await get_ai_model_for_edit(id);
    if (!model) return res.status(404).json(fail('api.ai.notFound'));
    res.set('Cache-Control', 'no-store'); // klucz nie może zostać w cache przeglądarki/proxy
    return res.json(ok('', model));
  } catch (error) {
    const mapped = aiErrorResponse(error);
    if (mapped) return res.status(mapped.status).json(mapped.body);
    logger.error('Błąd GET /admin/ai/models/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/admin/ai/models/:id — edycja (zmiana serwera bez nowego klucza usuwa stary klucz). */
adminAiApi.patch('/models/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.ai.notFound'));
  const parsed = aiModelUpdateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
  try {
    const result = await update_ai_model(id, parsed.data);
    if (result === 'notFound') return res.status(404).json(fail('api.ai.notFound'));
    return res.json(ok(result === 'updatedKeyCleared' ? 'api.ai.updatedKeyCleared' : 'api.ai.updated'));
  } catch (error) {
    const mapped = aiErrorResponse(error);
    if (mapped) return res.status(mapped.status).json(mapped.body);
    logger.error('Błąd PATCH /admin/ai/models/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** DELETE /api/admin/ai/models/:id */
adminAiApi.delete('/models/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.ai.notFound'));
  try {
    if (!(await delete_ai_model(id))) return res.status(404).json(fail('api.ai.notFound'));
    return res.json(ok('api.ai.deleted'));
  } catch (error) {
    logger.error('Błąd DELETE /admin/ai/models/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/ai/models/:id/test — krótkie zapytanie TYLKO do tego modelu. */
adminAiApi.post('/models/:id/test', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.ai.notFound'));
  try {
    const model = await get_runtime_model(id);
    if (!model) return res.status(404).json(fail('api.ai.notFound'));
    const started = Date.now();
    const result = await generateWithModels([model], {
      purpose: 'test',
      messages: [{ role: 'user', content: 'Napisz po polsku jedno krótkie zdanie o świeżych truskawkach.' }],
      maxTokens: 60,
    });
    return res.json(ok('api.ai.testOk', { sample: result.text.slice(0, 300), latencyMs: Date.now() - started }));
  } catch (error) {
    const mapped = aiErrorResponse(error);
    if (mapped) return res.status(mapped.status).json(mapped.body);
    logger.error('Błąd POST /admin/ai/models/:id/test', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
