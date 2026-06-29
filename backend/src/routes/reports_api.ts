import { Router } from 'express';
import { requireAuth, forbidAdmin } from '../middleware/require-auth.js';
import { fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { validationFields } from '../lib/validation.js';
import { createReportSchema } from '../config/schemas.js';
import { create_report } from '../query/reports/create_report.js';

export const reportsApi = Router();

/** POST /api/reports — zgłoszenie treści przez zalogowanego użytkownika (nie admina). */
reportsApi.post('/', requireAuth, forbidAdmin, async (req, res) => {
  try {
    const parsed = createReportSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    }
    const env = await create_report(parsed.data, req.user!.id);
    if (env.error) return res.status(400).json(env);
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /api/reports', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
