import { Router } from 'express';
import { requireAuth } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { writeAudit } from '../lib/audit.js';
import { updateLocationSchema } from '../config/schemas.js';
import { validationFields } from '../lib/validation.js';
import { get_location } from '../query/users/get_location.js';
import { update_location } from '../query/users/update_location.js';
import { geocodeAddress } from '../lib/geocode.js';

/**
 * Trasy lokalizacji — każdy zalogowany użytkownik (te same kolumny `users.loc_*`):
 *  - rolnik: położenie pola (z opisem dojazdu),
 *  - klient: jego okolica (pod „oferty w pobliżu"); pole „Dojazd" ukrywa front.
 */
export const locationApi = Router();
locationApi.use(requireAuth);

/** GET /api/location — lokalizacja pola zalogowanego rolnika. */
locationApi.get('/', async (req, res) => {
  try {
    const data = await get_location(req.user!.id);
    if (!data) return res.status(404).json(fail('api.location.notFound'));
    res.json(ok('', data));
  } catch (error) {
    logger.error('Błąd GET /location', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/location — zapis lokalizacji. */
locationApi.patch('/', async (req, res) => {
  try {
    const parsed = updateLocationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    }
    const userId = req.user!.id;
    await update_location(userId, {
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      address: parsed.data.address ?? null,
      directions: parsed.data.directions ?? null,
    });
    await writeAudit({
      userId,
      userEmail: null,
      action: 'update',
      entityType: 'user',
      entityId: userId,
      dataAfter: { location: true },
      ip: req.ip,
      userAgent: req.get('user-agent'),
    }).catch(() => undefined);
    const data = await get_location(userId);
    res.json(ok('api.location.saved', data));
  } catch (error) {
    logger.error('Błąd PATCH /location', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/location/geocode?q= — proxy do Nominatim (PL). */
locationApi.get('/geocode', async (req, res) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (!q || q.length > 200) return res.status(400).json(fail('api.location.geocodeQuery'));
    const results = await geocodeAddress(q);
    res.json(ok('', results));
  } catch (error) {
    logger.error('Błąd /location/geocode', { error });
    res.status(502).json(fail('api.location.geocodeFailed'));
  }
});
