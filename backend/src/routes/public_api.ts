import { Router } from 'express';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { list_public_offers } from '../query/offers/list_public_offers.js';
import { list_categories } from '../query/categories/list_categories.js';

// Publiczny katalog ofert — BEZ logowania. Przeglądanie ofert jest dostępne dla każdego
// (klient nie musi mieć konta), więc te trasy nie przechodzą przez requireAuth.
export const publicApi = Router();

/** GET /api/public/offers — aktywne oferty wszystkich rolników (strona główna). */
publicApi.get('/offers', async (_req, res) => {
  try {
    res.send(ok('', await list_public_offers()));
  } catch (error) {
    logger.error('Błąd /public/offers', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/categories — słownik kategorii (do filtrów katalogu). */
publicApi.get('/categories', async (_req, res) => {
  try {
    res.send(ok('', await list_categories()));
  } catch (error) {
    logger.error('Błąd /public/categories', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
