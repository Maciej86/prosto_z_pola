import { Router } from 'express';
import { fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { validationFields } from '../lib/validation.js';
import { env } from '../config/env.js';
import { trackEventSchema } from '../config/schemas.js';
import {
  createRateLimiter,
  deviceFromUserAgent,
  isBot,
  ownHostsFrom,
  prefersNoTracking,
  referrerHost,
  visitorHash,
} from '../lib/analytics.js';
import { get_daily_salt, record_event } from '../query/analytics/record_event.js';

// Zbieranie zdarzeń z frontu (track()). Publiczne — bez logowania i bez ciasteczek.
// Odpowiedź to zawsze 204 (albo 400 przy złym kształcie): przeglądarka nic z niej nie
// czyta, a jednolita odpowiedź nie zdradza, czy zdarzenie zostało zapisane.
export const analyticsApi = Router();

const allow = createRateLimiter(60); // max 60 zdarzeń/min z jednego IP
const ownHosts = ownHostsFrom([env.app.url, ...env.corsOrigins]);

/** POST /api/analytics/events — jedno zdarzenie { event, path, props?, utm*, referrer? }. */
analyticsApi.post('/events', async (req, res) => {
  try {
    const ua = req.get('user-agent') ?? '';
    const ip = req.ip ?? '';
    // Bez zapisu: boty, prośba o brak śledzenia (DNT/GPC), przekroczony limit.
    if (isBot(ua) || prefersNoTracking({ dnt: req.get('dnt'), secGpc: req.get('sec-gpc') }) || !allow(ip)) {
      return res.status(204).end();
    }

    const parsed = trackEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    }

    const salt = await get_daily_salt();
    await record_event({
      input: parsed.data,
      referrerHost: referrerHost(parsed.data.referrer, ownHosts),
      device: deviceFromUserAgent(ua),
      visitorHash: visitorHash(salt, ip, ua),
    });
    return res.status(204).end();
  } catch (error) {
    logger.error('Błąd POST /analytics/events', { error });
    return res.status(204).end(); // analityka nigdy nie psuje strony
  }
});
