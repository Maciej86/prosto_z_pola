import { Router } from 'express';
import { requireAuth, requireFarmer } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { createEventSchema } from '../config/schemas.js';
import { validationFields } from '../lib/validation.js';
import { isOwnedPhotoUrl } from '../lib/offer-image.js';
import { create_event } from '../query/events/create_event.js';
import { list_my_events } from '../query/events/list_my_events.js';
import { list_attending_events } from '../query/events/list_attending_events.js';
import type { EventStatusFilter } from '../query/events/event_select.js';
import { decodeCursor } from '../lib/cursor.js';
import { get_my_event } from '../query/events/get_my_event.js';
import { update_event } from '../query/events/update_event.js';
import { set_event_hidden } from '../query/events/set_event_hidden.js';
import { delete_event } from '../query/events/delete_event.js';

export const eventsApi = Router();

// Trasy wydarzeń tylko dla zalogowanego ROLNIKA (guard per-trasa, jak w offersApi).
const farmerOnly = [requireAuth, requireFarmer];

const ctxFrom = (req: import('express').Request) => ({
  organizerId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent'),
});

// Argumenty paginacji kursorowej z query (jak w trasach rezerwacji).
const pageArgs = (req: import('express').Request) => ({
  cursor: decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : ''),
  limit: Number(req.query.limit) || 15,
});

/** Czyta `?status` (allowlist) — nieznana wartość → 'all'. */
const eventStatusFilter = (req: import('express').Request): EventStatusFilter => {
  const s = req.query.status;
  return s === 'ongoing' || s === 'upcoming' || s === 'ended' ? s : 'all';
};

// UWAGA: /mine MUSI być przed /:id, inaczej Express dopasuje /mine do :id.
/** GET /api/events/mine — wydarzenia zalogowanego rolnika („Organizuję"). */
eventsApi.get('/mine', ...farmerOnly, async (req, res) => {
  try {
    res.send(ok('', await list_my_events(req.user!.id)));
  } catch (error) {
    logger.error('Błąd /events/mine', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/events/attending — wydarzenia, w których zalogowany bierze udział. */
eventsApi.get('/attending', requireAuth, async (req, res) => {
  try {
    const { cursor, limit } = pageArgs(req);
    res.send(ok('', await list_attending_events(req.user!.id, cursor, limit, eventStatusFilter(req))));
  } catch (error) {
    logger.error('Błąd /events/attending', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/events/:id — własne wydarzenie do edycji. */
eventsApi.get('/:id', ...farmerOnly, async (req, res) => {
  try {
    const data = await get_my_event(req.user!.id, Number(req.params.id));
    if (!data) return res.status(404).json(fail('api.events.notFound'));
    res.send(ok('', data));
  } catch (error) {
    logger.error('Błąd /events/:id (get)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/events/:id — edycja własnego wydarzenia. */
eventsApi.patch('/:id', ...farmerOnly, async (req, res) => {
  try {
    const result = createEventSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }
    const organizerId = req.user!.id;
    if (result.data.photos.length && result.data.photos.some((u) => !isOwnedPhotoUrl(u, organizerId))) {
      return res.status(400).json(fail('api.validation.event.photoOwnership'));
    }
    const envelope = await update_event(Number(req.params.id), result.data, ctxFrom(req));
    res.status(envelope.error ? (envelope.message === 'api.events.notFound' ? 404 : 400) : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /events/:id (patch)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/events/:id/hide — ukryj. */
eventsApi.patch('/:id/hide', ...farmerOnly, async (req, res) => {
  try {
    const envelope = await set_event_hidden(Number(req.params.id), true, ctxFrom(req));
    res.status(envelope.error ? 404 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /events/:id/hide', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/events/:id/show — pokaż. */
eventsApi.patch('/:id/show', ...farmerOnly, async (req, res) => {
  try {
    const envelope = await set_event_hidden(Number(req.params.id), false, ctxFrom(req));
    res.status(envelope.error ? 404 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /events/:id/show', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** DELETE /api/events/:id — twarde usunięcie. */
eventsApi.delete('/:id', ...farmerOnly, async (req, res) => {
  try {
    const envelope = await delete_event(Number(req.params.id), ctxFrom(req));
    res.status(envelope.error ? 404 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /events/:id (delete)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/events — utwórz wydarzenie. */
eventsApi.post('/', ...farmerOnly, async (req, res) => {
  try {
    const result = createEventSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }
    const organizerId = req.user!.id;
    if (result.data.photos.length && result.data.photos.some((u) => !isOwnedPhotoUrl(u, organizerId))) {
      return res.status(400).json(fail('api.validation.event.photoOwnership'));
    }
    const envelope = await create_event(result.data, {
      organizerId,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(envelope.error ? 400 : 201).json(envelope);
  } catch (error) {
    logger.error('Błąd /events (post)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
