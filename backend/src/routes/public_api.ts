import { Router } from 'express';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { decodeCursor } from '../lib/cursor.js';
import { geocodeAddress } from '../lib/geocode.js';
import { list_public_offers } from '../query/offers/list_public_offers.js';
import { parseCatalogQuery } from '../query/offers/offer_catalog_select.js';
import { get_public_offer } from '../query/offers/get_public_offer.js';
import { list_public_offers_by_ids } from '../query/offers/list_public_offers_by_ids.js';
import { list_reviews_for_offer } from '../query/offers/list_reviews_for_offer.js';
import { list_categories } from '../query/categories/list_categories.js';
import { get_public_farmer } from '../query/farmers/get_public_farmer.js';
import { farmer_exists } from '../query/farmers/farmer_exists.js';
import { list_reviews_about } from '../query/reviews/list_reviews_about.js';
import { get_public_event } from '../query/events/get_public_event.js';
import { list_public_farmer_events } from '../query/events/list_public_farmer_events.js';
import { list_public_events } from '../query/events/list_public_events.js';
import { list_public_events_by_ids } from '../query/events/list_public_events_by_ids.js';
import { parseEventCatalogQuery } from '../query/events/event_catalog_select.js';
import { optionalAuth, forbidAdmin } from '../middleware/require-auth.js';
import { parseAttendToken } from '../config/schemas.js';
import { join_event } from '../query/events/join_event.js';
import { leave_event } from '../query/events/leave_event.js';

// Publiczny katalog ofert — BEZ logowania. Przeglądanie ofert jest dostępne dla każdego
// (klient nie musi mieć konta), więc te trasy nie przechodzą przez requireAuth.
export const publicApi = Router();

/** „1,2,3" → unikalne dodatnie inty (max 50). Pusta/zła wartość → []. */
const parseIds = (raw: unknown): number[] => {
  if (typeof raw !== 'string') return [];
  const out = new Set<number>();
  for (const part of raw.split(',')) {
    const n = Number(part.trim());
    if (Number.isInteger(n) && n > 0) out.add(n);
    if (out.size >= 50) break;
  }
  return [...out];
};

/** GET /api/public/offers/batch?ids=1,2,3 — oferty do strony „Ulubione" (też wycofane). */
publicApi.get('/offers/batch', async (req, res) => {
  try {
    const ids = parseIds(req.query.ids);
    res.json(ok('', await list_public_offers_by_ids(ids)));
  } catch (error) {
    logger.error('Błąd /public/offers/batch', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/offers — aktywne oferty, filtrowane/sortowane/paginowane (strona główna). */
publicApi.get('/offers', async (req, res) => {
  try {
    const filters = parseCatalogQuery(req.query as Record<string, unknown>);
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const limit = Number(req.query.limit) || 15;
    res.json(ok('', await list_public_offers(filters, cursor, limit)));
  } catch (error) {
    logger.error('Błąd /public/offers', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/offers/:id — szczegóły jednej aktywnej oferty + sprzedawca. */
publicApi.get('/offers/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.offer.notFound'));
    const offer = await get_public_offer(id);
    if (!offer) return res.status(404).json(fail('api.offer.notFound'));
    res.json(ok('', offer));
  } catch (error) {
    logger.error('Błąd /public/offers/:id', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/offers/:id/reviews — opinie o sprzedawcy oferty (publiczny odczyt, stronicowane). */
publicApi.get('/offers/:id/reviews', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.offer.notFound'));
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const limit = Number(req.query.limit) || 15;
    const page = await list_reviews_for_offer(id, cursor, limit);
    if (!page) return res.status(404).json(fail('api.offer.notFound'));
    res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd /public/offers/:id/reviews', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/farmers/:id — publiczny profil gospodarstwa (do strony /gospodarstwo). */
publicApi.get('/farmers/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.farmer.notFound'));
    const farmer = await get_public_farmer(id);
    if (!farmer) return res.status(404).json(fail('api.farmer.notFound'));
    res.json(ok('', farmer));
  } catch (error) {
    logger.error('Błąd /public/farmers/:id', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/farmers/:id/reviews — opinie o gospodarstwie (publiczny odczyt, stronicowane). */
publicApi.get('/farmers/:id/reviews', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.farmer.notFound'));
    // Walidacja: opinie pokazujemy tylko dla istniejącego rolnika (spójnie z /farmers/:id).
    // Lekki `farmer_exists` (SELECT 1) — bez podzapytania COUNT z `get_public_farmer`,
    // bo strażnik jest wołany przy każdej stronie paginacji opinii.
    if (!(await farmer_exists(id))) return res.status(404).json(fail('api.farmer.notFound'));
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const limit = Number(req.query.limit) || 15;
    res.json(ok('', await list_reviews_about(id, cursor, limit)));
  } catch (error) {
    logger.error('Błąd /public/farmers/:id/reviews', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/farmers/:id/events — widoczne wydarzenia rolnika (aktualne najpierw), stronami. */
publicApi.get('/farmers/:id/events', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.farmer.notFound'));
    if (!(await farmer_exists(id))) return res.status(404).json(fail('api.farmer.notFound'));
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const limit = Number(req.query.limit) || 15;
    res.json(ok('', await list_public_farmer_events(id, cursor, limit)));
  } catch (error) {
    logger.error('Błąd /public/farmers/:id/events', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/events — widoczne wydarzenia wszystkich rolników, filtrowane/paginowane (katalog). */
publicApi.get('/events', async (req, res) => {
  try {
    const filters = parseEventCatalogQuery(req.query as Record<string, unknown>);
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const limit = Number(req.query.limit) || 15;
    res.json(ok('', await list_public_events(filters, cursor, limit)));
  } catch (error) {
    logger.error('Błąd /public/events', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/events/batch?ids=1,2,3 — wydarzenia do strony „Ulubione" (też ukryte). */
publicApi.get('/events/batch', async (req, res) => {
  try {
    const ids = parseIds(req.query.ids);
    res.json(ok('', await list_public_events_by_ids(ids)));
  } catch (error) {
    logger.error('Błąd /public/events/batch', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/events/:id — szczegóły + uczestnictwo (count, ostatnich 5, youAttend). */
publicApi.get('/events/:id', optionalAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.events.notFound'));
    const userId = req.user?.id ?? null;
    const token = req.user ? null : parseAttendToken(req.query.token);
    const event = await get_public_event(id, userId, token);
    if (!event) return res.status(404).json(fail('api.events.notFound'));
    res.json(ok('', event));
  } catch (error) {
    logger.error('Błąd /public/events/:id', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/public/events/:id/attendees — dołącz (zalogowany lub anonim z tokenem). */
publicApi.post('/events/:id/attendees', optionalAuth, forbidAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.events.notFound'));
    const userId = req.user?.id ?? null;
    const token = req.user ? null : parseAttendToken(req.body?.token);
    if (userId == null && !token) return res.status(400).json(fail('api.validation.attend.token'));
    const summary = await join_event(id, userId, token);
    if (!summary) return res.status(404).json(fail('api.events.notFound'));
    res.json(ok('', summary));
  } catch (error) {
    logger.error('Błąd /public/events/:id/attendees (post)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** DELETE /api/public/events/:id/attendees — zrezygnuj. Token anonima w query (?token=). */
publicApi.delete('/events/:id/attendees', optionalAuth, forbidAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.events.notFound'));
    const userId = req.user?.id ?? null;
    const token = req.user ? null : parseAttendToken(req.query.token);
    if (userId == null && !token) return res.status(400).json(fail('api.validation.attend.token'));
    const summary = await leave_event(id, userId, token);
    if (!summary) return res.status(404).json(fail('api.events.notFound'));
    res.json(ok('', summary));
  } catch (error) {
    logger.error('Błąd /public/events/:id/attendees (delete)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/categories — słownik kategorii (do filtrów katalogu). */
publicApi.get('/categories', async (_req, res) => {
  try {
    res.json(ok('', await list_categories()));
  } catch (error) {
    logger.error('Błąd /public/categories', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/geocode?q= — PUBLICZNE geokodowanie miejscowości (proxy Nominatim PL).
 *  Reużywa lib/geocode.ts; potrzebne, bo katalog filtruje po odległości też dla anonima. */
publicApi.get('/geocode', async (req, res) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (!q || q.length > 200) return res.status(400).json(fail('api.location.geocodeQuery'));
    res.json(ok('', await geocodeAddress(q)));
  } catch (error) {
    logger.error('Błąd /public/geocode', { error });
    res.status(502).json(fail('api.location.geocodeFailed'));
  }
});
