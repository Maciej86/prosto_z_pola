import { Router, type Request } from 'express';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { validationFields } from '../lib/validation.js';
import { radarItemStatusSchema, radarSourceSchema } from '../config/schemas.js';
import {
  create_radar_source,
  delete_radar_source,
  get_radar_item,
  list_own_upcoming_events,
  list_radar_items,
  list_radar_sources,
  set_radar_item_status,
  update_radar_source,
  type RadarItemStatus,
} from '../query/radar/radar.js';
import { runRadar, runRadarSourceById } from '../lib/radar/run.js';
import { create_marketing_post } from '../query/marketing/posts.js';

// /api/admin/marketing/radar/* — montowane w admin_marketing_api (tam strażnik admina).
export const radarRouter = Router();

const parseId = (raw: string): number | null => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const ITEM_STATUSES: RadarItemStatus[] = ['new', 'relevant', 'dismissed', 'used'];

radarRouter.get('/sources', async (_req, res) => {
  try {
    return res.json(ok('', await list_radar_sources()));
  } catch (error) {
    logger.error('Błąd GET radar/sources', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

radarRouter.post('/sources', async (req, res) => {
  const parsed = radarSourceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
  try {
    const id = await create_radar_source(parsed.data);
    return res.status(201).json(ok('api.radar.sourceSaved', { id }));
  } catch (error) {
    logger.error('Błąd POST radar/sources', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

radarRouter.put('/sources/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.radar.sourceNotFound'));
  const parsed = radarSourceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
  try {
    if (!(await update_radar_source(id, parsed.data))) return res.status(404).json(fail('api.radar.sourceNotFound'));
    return res.json(ok('api.radar.sourceSaved'));
  } catch (error) {
    logger.error('Błąd PUT radar/sources/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

radarRouter.delete('/sources/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.radar.sourceNotFound'));
  try {
    if (!(await delete_radar_source(id))) return res.status(404).json(fail('api.radar.sourceNotFound'));
    return res.json(ok('api.radar.sourceDeleted'));
  } catch (error) {
    logger.error('Błąd DELETE radar/sources/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /radar/fetch — pobiera wszystkie włączone źródła (albo jedno: ?sourceId=). */
radarRouter.post('/fetch', async (req, res) => {
  try {
    const sourceId = req.query.sourceId ? parseId(String(req.query.sourceId)) : null;
    if (req.query.sourceId && !sourceId) return res.status(404).json(fail('api.radar.sourceNotFound'));
    if (sourceId) {
      const one = await runRadarSourceById(sourceId);
      if (!one) return res.status(404).json(fail('api.radar.sourceNotFound'));
      return res.json(ok('api.radar.fetched', [one]));
    }
    return res.json(ok('api.radar.fetched', await runRadar()));
  } catch (error) {
    logger.error('Błąd POST radar/fetch', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

radarRouter.get('/items', async (req, res) => {
  try {
    const status = ITEM_STATUSES.find((s) => s === req.query.status) ?? 'new';
    return res.json(ok('', await list_radar_items(status)));
  } catch (error) {
    logger.error('Błąd GET radar/items', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

radarRouter.patch('/items/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.radar.itemNotFound'));
  const parsed = radarItemStatusSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
  try {
    if (!(await set_radar_item_status(id, parsed.data.status))) return res.status(404).json(fail('api.radar.itemNotFound'));
    return res.json(ok('api.radar.itemUpdated'));
  } catch (error) {
    logger.error('Błąd PATCH radar/items/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /radar/items/:id/post — szkic posta w Studiu na podstawie wydarzenia z radaru. */
radarRouter.post('/items/:id/post', async (req: Request, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.radar.itemNotFound'));
  try {
    const item = await get_radar_item(id);
    if (!item) return res.status(404).json(fail('api.radar.itemNotFound'));
    const facts = [
      `Wydarzenie w okolicy: ${item.title}.`,
      item.eventDate ? `Data: ${item.eventDate}.` : null,
      item.place ? `Miejsce: ${item.place}.` : null,
      item.summary ? `Opis ze źródła: ${item.summary}` : null,
      item.url ? `Źródło: ${item.url}` : null,
      'Pomysł: nawiąż do tego wydarzenia (np. co w tym czasie dojrzewa, zaproś wystawców do wystawienia ofert, podpowiedz kupującym). Nie dopisuj faktów spoza tej notki.',
    ].filter(Boolean);
    const postId = await create_marketing_post(
      {
        title: `Wydarzenie: ${item.title}`.slice(0, 160),
        brief: facts.join('\n'),
        channels: ['facebook_page', 'instagram'],
        plannedFor: null,
        radarItemId: item.id,
      },
      req.user!.id,
    );
    return res.status(201).json(ok('api.marketing.postCreated', { id: postId }));
  } catch (error) {
    logger.error('Błąd POST radar/items/:id/post', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /radar/own-events — nasze nadchodzące wydarzenia z aplikacji. */
radarRouter.get('/own-events', async (_req, res) => {
  try {
    return res.json(ok('', await list_own_upcoming_events()));
  } catch (error) {
    logger.error('Błąd GET radar/own-events', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
