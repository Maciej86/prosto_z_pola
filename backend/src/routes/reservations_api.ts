import { Router } from 'express';
import { requireAuth, requireFarmer, forbidAdmin } from '../middleware/require-auth.js';
import { decodeCursor } from '../lib/cursor.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { validationFields } from '../lib/validation.js';
import { createReservationSchema } from '../config/schemas.js';
import { create_reservation } from '../query/reservations/create_reservation.js';
import { list_customer_reservations } from '../query/reservations/list_customer_reservations.js';
import { list_farmer_reservations } from '../query/reservations/list_farmer_reservations.js';
import { get_reservation_by_code } from '../query/reservations/get_reservation_by_code.js';
import {
  cancel_reservation,
  confirm_reservation,
  fulfill_reservation,
  reject_reservation,
} from '../query/reservations/reservation_actions.js';

/**
 * Trasy rezerwacji. Autoryzacja jest PER-TRASA (nie router-level), bo podgląd po kodzie
 * QR musi być publiczny, a reszta wymaga logowania (część dodatkowo roli rolnika).
 * Router montujemy PRZED „łapaczem" `/api` (offersApi), inaczej jego requireFarmer
 * przechwyciłby te ścieżki.
 */
export const reservationsApi = Router();

/** Czyta `?cursor` i `?limit` z query (limit walidowany w warstwie zapytań). */
const pageArgs = (req: import('express').Request) => ({
  cursor: decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : ''),
  limit: Number(req.query.limit) || 15,
});

/** Czyta `?status` (allowlist) — nieznana wartość → 'all'. */
const statusFilter = (
  req: import('express').Request,
): 'all' | 'pending' | 'confirmed' | 'fulfilled' | 'rejected' => {
  const s = req.query.status;
  return s === 'pending' || s === 'confirmed' || s === 'fulfilled' || s === 'rejected' ? s : 'all';
};

const actorCtx = (req: import('express').Request) => ({
  actorId: req.user!.id,
  userEmail: null,
  ip: req.ip,
  userAgent: req.get('user-agent'),
});

/** POST /api/reservations — utwórz rezerwację (każdy zalogowany: klient lub rolnik). */
reservationsApi.post('/', requireAuth, forbidAdmin, async (req, res) => {
  try {
    const result = createReservationSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }
    const envelope = await create_reservation(result.data, {
      customerId: req.user!.id,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(envelope.error ? 400 : 201).json(envelope);
  } catch (error) {
    logger.error('Błąd POST /reservations', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/reservations/mine — rezerwacje zalogowanego klienta. */
reservationsApi.get('/mine', requireAuth, async (req, res) => {
  try {
    const { cursor, limit } = pageArgs(req);
    res.json(ok('', await list_customer_reservations(req.user!.id, cursor, limit, statusFilter(req))));
  } catch (error) {
    logger.error('Błąd GET /reservations/mine', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/reservations/incoming — rezerwacje od klientów do ofert rolnika. */
reservationsApi.get('/incoming', requireAuth, requireFarmer, async (req, res) => {
  try {
    const { cursor, limit } = pageArgs(req);
    res.json(ok('', await list_farmer_reservations(req.user!.id, cursor, limit, statusFilter(req))));
  } catch (error) {
    logger.error('Błąd GET /reservations/incoming', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/reservations/code/:code — PUBLICZNY podgląd po kodzie QR (strona skanu). */
reservationsApi.get('/code/:code', async (req, res) => {
  try {
    const reservation = await get_reservation_by_code(req.params.code);
    if (!reservation) return res.status(404).json(fail('api.reservations.notFound'));
    res.json(ok('', reservation));
  } catch (error) {
    logger.error('Błąd GET /reservations/code/:code', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/reservations/code/:code/fulfill — rolnik-właściciel potwierdza odbiór. */
reservationsApi.post('/code/:code/fulfill', requireAuth, requireFarmer, async (req, res) => {
  try {
    const envelope = await fulfill_reservation(req.params.code, actorCtx(req));
    res.status(envelope.error ? 400 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd POST /reservations/code/:code/fulfill', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/reservations/:id/confirm — rolnik potwierdza rezerwację. */
reservationsApi.patch('/:id/confirm', requireAuth, requireFarmer, async (req, res) => {
  try {
    const envelope = await confirm_reservation(Number(req.params.id), actorCtx(req));
    res.status(envelope.error ? 400 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd PATCH /reservations/:id/confirm', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/reservations/:id/reject — rolnik odrzuca rezerwację. */
reservationsApi.patch('/:id/reject', requireAuth, requireFarmer, async (req, res) => {
  try {
    const envelope = await reject_reservation(Number(req.params.id), actorCtx(req));
    res.status(envelope.error ? 400 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd PATCH /reservations/:id/reject', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/reservations/:id/cancel — klient wycofuje własną rezerwację. */
reservationsApi.patch('/:id/cancel', requireAuth, async (req, res) => {
  try {
    const envelope = await cancel_reservation(Number(req.params.id), actorCtx(req));
    res.status(envelope.error ? 400 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd PATCH /reservations/:id/cancel', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
