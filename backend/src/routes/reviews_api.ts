import { Router } from 'express';
import { requireAuth, forbidAdmin } from '../middleware/require-auth.js';
import { decodeCursor } from '../lib/cursor.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { validationFields } from '../lib/validation.js';
import { upsertReviewSchema } from '../config/schemas.js';
import { list_reviews_about } from '../query/reviews/list_reviews_about.js';
import { list_reviews_by } from '../query/reviews/list_reviews_by.js';
import { get_my_review_for_farmer } from '../query/reviews/get_my_review_for_farmer.js';
import { upsert_review } from '../query/reviews/upsert_review.js';

/**
 * Trasy opinii. Wszystkie wymagają logowania (oceniać może tylko zalogowany użytkownik).
 * Montowany PRZED „łapaczem" `/api` (offersApi), żeby jego requireFarmer nie przejął ścieżek.
 */
export const reviewsApi = Router();
reviewsApi.use(requireAuth);

/** Czyta `?cursor` i `?limit` z query (limit walidowany w warstwie zapytań). */
const pageArgs = (req: import('express').Request) => ({
  cursor: decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : ''),
  limit: Number(req.query.limit) || 15,
});

const reviewFilter = (req: import('express').Request): 'all' | 'positive' | 'negative' => {
  const f = req.query.filter;
  return f === 'positive' || f === 'negative' ? f : 'all';
};

/** GET /api/reviews/about-me — opinie o zalogowanym użytkowniku (zakładka „o mnie"). */
reviewsApi.get('/about-me', async (req, res) => {
  try {
    const { cursor, limit } = pageArgs(req);
    res.json(ok('', await list_reviews_about(req.user!.id, cursor, limit, reviewFilter(req))));
  } catch (error) {
    logger.error('Błąd GET /reviews/about-me', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/reviews/mine — opinie napisane przez zalogowanego użytkownika. */
reviewsApi.get('/mine', async (req, res) => {
  try {
    const { cursor, limit } = pageArgs(req);
    res.json(ok('', await list_reviews_by(req.user!.id, cursor, limit)));
  } catch (error) {
    logger.error('Błąd GET /reviews/mine', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/reviews/for-farmer/:farmerId — moja opinia o danym rolniku (prefill) lub null. */
reviewsApi.get('/for-farmer/:farmerId', async (req, res) => {
  try {
    const review = await get_my_review_for_farmer(req.user!.id, Number(req.params.farmerId));
    res.json(ok('', review));
  } catch (error) {
    logger.error('Błąd GET /reviews/for-farmer/:farmerId', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/reviews — wystaw lub zaktualizuj opinię o rolniku. */
reviewsApi.post('/', forbidAdmin, async (req, res) => {
  try {
    const result = upsertReviewSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }
    const envelope = await upsert_review(result.data, {
      authorId: req.user!.id,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(envelope.error ? 400 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd POST /reviews', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
