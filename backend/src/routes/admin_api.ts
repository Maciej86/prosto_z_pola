import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { get_admin_me } from '../query/admin/get_admin_me.js';

/**
 * Router panelu administratora. KAŻDA trasa wymaga zalogowanego admina
 * (`requireAuth` + `requireAdmin`). Na etapie Fundamentu jedyny endpoint to
 * `GET /me` — potwierdza dostęp i służy do testu łańcucha strażników.
 */
export const adminApi = Router();

const adminOnly = [requireAuth, requireAdmin];

/** GET /api/admin/me — podstawowe dane zalogowanego admina. */
adminApi.get('/me', ...adminOnly, async (req, res) => {
  try {
    const me = await get_admin_me(req.user!.id);
    if (!me) return res.status(404).json(fail('api.admin.notFound'));
    return res.json(ok('', me));
  } catch (error) {
    logger.error('Błąd GET /admin/me', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
