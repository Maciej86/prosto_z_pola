import { Router } from 'express';
import { requireAuth, requireFarmer } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { createEventSchema } from '../config/schemas.js';
import { validationFields } from '../lib/validation.js';
import { isOwnedPhotoUrl } from '../lib/offer-image.js';
import { create_event } from '../query/events/create_event.js';
import { list_my_events } from '../query/events/list_my_events.js';

export const eventsApi = Router();

// Trasy wydarzeń tylko dla zalogowanego ROLNIKA (guard per-trasa, jak w offersApi).
const farmerOnly = [requireAuth, requireFarmer];

/** GET /api/events/mine — wydarzenia zalogowanego rolnika („Organizuję"). */
eventsApi.get('/mine', ...farmerOnly, async (req, res) => {
  try {
    res.send(ok('', await list_my_events(req.user!.id)));
  } catch (error) {
    logger.error('Błąd /events/mine', { error });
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
