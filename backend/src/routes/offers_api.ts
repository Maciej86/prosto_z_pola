import { Router } from 'express';
import { requireAuth, requireFarmer, requireFarmerOrAdmin } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { list_units } from '../query/units/list_units.js';
import { list_categories } from '../query/categories/list_categories.js';
import { list_my_offers } from '../query/offers/list_my_offers.js';
import { createOfferSchema, updateOfferSchema } from '../config/schemas.js';
import { validationFields } from '../lib/validation.js';
import { get_my_offer } from '../query/offers/get_my_offer.js';
import { create_offer } from '../query/offers/create_offer.js';
import { update_offer } from '../query/offers/update_offer.js';
import { archive_offer } from '../query/offers/archive_offer.js';
import { restore_offer } from '../query/offers/restore_offer.js';
import { delete_offer } from '../query/offers/delete_offer.js';
import { isOwnedPhotoUrl } from '../lib/offer-image.js';

export const offersApi = Router();

// Wszystkie trasy panelu ofert wymagają zalogowanego ROLNIKA. Strażnik wisi PER-TRASA
// (nie router-level), bo ten router jest montowany na szerokim `/api` — gdyby był na
// poziomie routera, blokowałby (403) każdą ścieżkę pod `/api`, która do niego spadnie,
// i kolejność montowania routerów w `server.ts` stawałaby się pułapką. Per-trasa = kolejność
// montowania nie ma znaczenia dla poprawności.
const farmerOnly = [requireAuth, requireFarmer];
// Słowniki referencyjne (kategorie, jednostki) — wspólne dla formularza rolnika i admina
// (admin moderuje/edycja cudzych ofert używa tego samego OfferForm). Klient nadal 403.
const farmerOrAdmin = [requireAuth, requireFarmerOrAdmin];

/** GET /api/units — słownik jednostek (do selecta). */
offersApi.get('/units', ...farmerOrAdmin, async (_req, res) => {
  try {
    res.send(ok('', await list_units()));
  } catch (error) {
    logger.error('Błąd /units', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/categories — słownik kategorii. */
offersApi.get('/categories', ...farmerOrAdmin, async (_req, res) => {
  try {
    res.send(ok('', await list_categories()));
  } catch (error) {
    logger.error('Błąd /categories', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/offers — moje oferty (rolnik widzi tylko swoje). */
offersApi.get('/offers', ...farmerOnly, async (req, res) => {
  try {
    res.send(ok('', await list_my_offers(req.user!.id)));
  } catch (error) {
    logger.error('Błąd /offers (lista)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/offers/:id — moja oferta do edycji. */
offersApi.get('/offers/:id', ...farmerOnly, async (req, res) => {
  try {
    const offer = await get_my_offer(req.user!.id, Number(req.params.id));
    if (!offer) return res.status(404).json(fail('api.offers.notFound'));
    res.send(ok('', offer));
  } catch (error) {
    logger.error('Błąd /offers/:id (get)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/offers — utwórz ofertę (szkic lub publikacja wg `publish`). */
offersApi.post('/offers', ...farmerOnly, async (req, res) => {
  try {
    const result = createOfferSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }
    const sellerId = req.user!.id;
    if (result.data.photos && result.data.photos.some((u) => !isOwnedPhotoUrl(u, sellerId))) {
      return res.status(400).json(fail('api.validation.offer.photoOwnership'));
    }
    const envelope = await create_offer(result.data, {
      sellerId,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(envelope.error ? 400 : 201).json(envelope);
  } catch (error) {
    logger.error('Błąd /offers (post)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/offers/:id — edytuj moją ofertę. */
offersApi.patch('/offers/:id', ...farmerOnly, async (req, res) => {
  try {
    const result = updateOfferSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }
    const sellerId = req.user!.id;
    if (result.data.photos && result.data.photos.some((u) => !isOwnedPhotoUrl(u, sellerId))) {
      return res.status(400).json(fail('api.validation.offer.photoOwnership'));
    }
    const envelope = await update_offer(Number(req.params.id), result.data, {
      sellerId,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(envelope.error ? 400 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /offers/:id (patch)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

const ctxFrom = (req: import('express').Request) => ({
  sellerId: req.user!.id,
  userEmail: null,
  ip: req.ip,
  userAgent: req.get('user-agent'),
});

/** PATCH /api/offers/:id/archive — „ukryj" (archiwizuj, przywracalne). */
offersApi.patch('/offers/:id/archive', ...farmerOnly, async (req, res) => {
  try {
    const envelope = await archive_offer(Number(req.params.id), ctxFrom(req));
    res.status(envelope.error ? 400 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /offers/:id/archive', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/offers/:id/restore — przywróć ukrytą ofertę (→ active). */
offersApi.patch('/offers/:id/restore', ...farmerOnly, async (req, res) => {
  try {
    const envelope = await restore_offer(Number(req.params.id), ctxFrom(req));
    res.status(envelope.error ? 400 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /offers/:id/restore', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** DELETE /api/offers/:id — twarde usunięcie (kaskada usuwa zdjęcia i rezerwacje). */
offersApi.delete('/offers/:id', ...farmerOnly, async (req, res) => {
  try {
    const envelope = await delete_offer(Number(req.params.id), ctxFrom(req));
    res.status(envelope.error ? 400 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /offers/:id (delete)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
