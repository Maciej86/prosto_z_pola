import { Router } from 'express';
import { requireAuth, requireFarmer } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { list_units } from '../query/units/list_units.js';
import { list_categories } from '../query/categories/list_categories.js';
import { list_my_offers } from '../query/offers/list_my_offers.js';

export const offersApi = Router();

// Wszystkie trasy panelu ofert wymagają zalogowanego ROLNIKA.
offersApi.use(requireAuth, requireFarmer);

/** GET /api/units — słownik jednostek (do selecta). */
offersApi.get('/units', async (_req, res) => {
  try {
    res.send(ok('', await list_units()));
  } catch (error) {
    logger.error('Błąd /units', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/categories — słownik kategorii. */
offersApi.get('/categories', async (_req, res) => {
  try {
    res.send(ok('', await list_categories()));
  } catch (error) {
    logger.error('Błąd /categories', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/offers — moje oferty (rolnik widzi tylko swoje). */
offersApi.get('/offers', async (req, res) => {
  try {
    res.send(ok('', await list_my_offers(req.user!.id)));
  } catch (error) {
    logger.error('Błąd /offers (lista)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
