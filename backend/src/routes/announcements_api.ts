import { Router } from 'express';
import { requireAuth, forbidAdmin } from '../middleware/require-auth.js';
import { decodeCursor } from '../lib/cursor.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { list_broadcasts_for_user } from '../query/broadcasts/list_broadcasts_for_user.js';
import { count_unread_broadcasts } from '../query/broadcasts/count_unread_broadcasts.js';

export const announcementsApi = Router();

/** GET /api/announcements/unread-count — plakietka nieprzeczytanych ogłoszeń. UWAGA: przed '/'. */
announcementsApi.get('/unread-count', requireAuth, forbidAdmin, async (req, res) => {
  try {
    const count = await count_unread_broadcasts(req.user!.id);
    return res.json(ok('', { count }));
  } catch (error) {
    logger.error('Błąd GET /api/announcements/unread-count', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/announcements — lista ogłoszeń usera (oznacza przeczytane na 1. stronie). */
announcementsApi.get('/', requireAuth, forbidAdmin, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const page = await list_broadcasts_for_user(req.user!.id, cursor, Number(req.query.limit) || 20);
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /api/announcements', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
