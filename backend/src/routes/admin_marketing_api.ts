import { Router, type Request, type Response } from 'express';
import { requireAuth, requireAdmin } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { validationFields } from '../lib/validation.js';
import { env } from '../config/env.js';
import {
  MARKETING_CHANNELS,
  marketingGenerateSchema,
  marketingGroupSchema,
  marketingPostCreateSchema,
  marketingPostUpdateSchema,
  marketingPublishedSchema,
  marketingVariantUpdateSchema,
  replyGenerateSchema,
  replySaveSchema,
  type MarketingChannel,
} from '../config/schemas.js';
import {
  approve_marketing_post,
  create_marketing_post,
  delete_marketing_post,
  get_marketing_post,
  isPanelAction,
  list_marketing_posts,
  mark_variant_published,
  save_variant,
  transition_marketing_post,
  update_marketing_post,
  type MarketingPostStatus,
} from '../query/marketing/posts.js';
import {
  create_marketing_group,
  delete_marketing_group,
  list_marketing_groups,
  update_marketing_group,
} from '../query/marketing/groups.js';
import { delete_marketing_reply, list_marketing_replies, save_marketing_reply } from '../query/marketing/replies.js';
import { generateReplies, generateVariants, withIssues } from '../lib/marketing/studio.js';
import { checkCompliance, hasBlockingIssues } from '../lib/marketing/compliance.js';
import { aiErrorResponse } from '../lib/ai/errors-http.js';
import { radarRouter } from './admin_radar_api.js';

// Panel admina → narzędzia marketingowe: Studio treści, grupy, asystent odpowiedzi, radar.
export const adminMarketingApi = Router();
adminMarketingApi.use(requireAuth, requireAdmin);
adminMarketingApi.use('/radar', radarRouter);

const parseId = (raw: string): number | null => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const isChannel = (v: string): v is MarketingChannel => (MARKETING_CHANNELS as readonly string[]).includes(v);
const STATUSES: MarketingPostStatus[] = ['draft', 'review', 'approved', 'published', 'archived'];

const badRequest = (res: Response, error: Parameters<typeof validationFields>[0]) =>
  res.status(400).json(fail('api.validation.failed', { fields: validationFields(error) }));

/** Wspólna obsługa błędów: AI → czytelny komunikat, reszta → log + 500. */
const handle = (res: Response, error: unknown, where: string) => {
  const mapped = aiErrorResponse(error);
  if (mapped) return res.status(mapped.status).json(mapped.body);
  logger.error(`Błąd ${where}`, { error });
  return res.status(500).json(fail('api.server.error'));
};

const sendPost = async (res: Response, id: number, message = '') => {
  const post = await get_marketing_post(id);
  if (!post) return res.status(404).json(fail('api.marketing.postNotFound'));
  return res.json(ok(message, withIssues(post)));
};

// ---------------------------------------------------------------- posty

adminMarketingApi.get('/posts', async (req, res) => {
  try {
    const raw = typeof req.query.status === 'string' ? req.query.status : undefined;
    const status = STATUSES.find((s) => s === raw);
    return res.json(ok('', await list_marketing_posts(status)));
  } catch (error) {
    return handle(res, error, 'GET /admin/marketing/posts');
  }
});

adminMarketingApi.post('/posts', async (req: Request, res) => {
  const parsed = marketingPostCreateSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  try {
    const id = await create_marketing_post(parsed.data, req.user!.id);
    res.status(201);
    return sendPost(res, id, 'api.marketing.postCreated');
  } catch (error) {
    return handle(res, error, 'POST /admin/marketing/posts');
  }
});

adminMarketingApi.get('/posts/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.marketing.postNotFound'));
  try {
    return sendPost(res, id);
  } catch (error) {
    return handle(res, error, 'GET /admin/marketing/posts/:id');
  }
});

adminMarketingApi.patch('/posts/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.marketing.postNotFound'));
  const parsed = marketingPostUpdateSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  try {
    if (!(await update_marketing_post(id, parsed.data))) return res.status(404).json(fail('api.marketing.postNotFound'));
    return sendPost(res, id, 'api.marketing.postSaved');
  } catch (error) {
    return handle(res, error, 'PATCH /admin/marketing/posts/:id');
  }
});

adminMarketingApi.delete('/posts/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.marketing.postNotFound'));
  try {
    if (!(await delete_marketing_post(id))) return res.status(404).json(fail('api.marketing.postNotFound'));
    return res.json(ok('api.marketing.postDeleted'));
  } catch (error) {
    return handle(res, error, 'DELETE /admin/marketing/posts/:id');
  }
});

/** POST /posts/:id/generate — AI pisze warianty (wszystkie albo wybrane kanały). */
adminMarketingApi.post('/posts/:id/generate', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.marketing.postNotFound'));
  const parsed = marketingGenerateSchema.safeParse(req.body ?? {});
  if (!parsed.success) return badRequest(res, parsed.error);
  try {
    const result = await generateVariants(id, parsed.data.channels);
    if (!result) return res.status(404).json(fail('api.marketing.postNotFound'));
    const message = result.errors.length > 0 ? 'api.marketing.generatedPartly' : 'api.marketing.generated';
    return res.json(ok(message, result));
  } catch (error) {
    return handle(res, error, 'POST /admin/marketing/posts/:id/generate');
  }
});

/** PATCH /posts/:id/variants/:channel — ręczna poprawka treści (i wybór grupy). */
adminMarketingApi.patch('/posts/:id/variants/:channel', async (req, res) => {
  const id = parseId(req.params.id);
  const channel = req.params.channel;
  if (!id || !isChannel(channel)) return res.status(404).json(fail('api.marketing.postNotFound'));
  const parsed = marketingVariantUpdateSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  try {
    const saved = await save_variant(id, channel, parsed.data.body, { aiModelLabel: null, groupId: parsed.data.groupId });
    if (!saved) return res.status(404).json(fail('api.marketing.postNotFound'));
    return sendPost(res, id, 'api.marketing.variantSaved');
  } catch (error) {
    return handle(res, error, 'PATCH /admin/marketing/posts/:id/variants/:channel');
  }
});

/** POST /posts/:id/actions/:action — submit | approve | reopen | archive. */
adminMarketingApi.post('/posts/:id/actions/:action', async (req: Request, res) => {
  const id = parseId(req.params.id);
  const action = req.params.action;
  if (!id || !isPanelAction(action)) return res.status(404).json(fail('api.marketing.postNotFound'));
  try {
    if (action === 'approve') {
      // Akceptacja atomowa: sprawdzenie zgodności i zmiana statusu w jednej transakcji.
      const approved = await approve_marketing_post(id, req.user!.id, (variants) =>
        variants
          .map((v) => ({ channel: v.channel, issues: checkCompliance(v.channel, v.body, env.brandName) }))
          .filter((v) => hasBlockingIssues(v.issues)),
      );
      if (approved.result === 'notFound') return res.status(404).json(fail('api.marketing.postNotFound'));
      if (approved.result === 'invalid') return res.status(409).json(fail('api.marketing.invalidTransition'));
      if (approved.result === 'blocked') return res.status(409).json(fail('api.marketing.blocked', { blocked: approved.blocked }));
      return sendPost(res, id, 'api.marketing.action.approve');
    }
    const result = await transition_marketing_post(id, action);
    if (result === 'notFound') return res.status(404).json(fail('api.marketing.postNotFound'));
    if (result === 'invalid') return res.status(409).json(fail('api.marketing.invalidTransition'));
    return sendPost(res, id, `api.marketing.action.${action}`);
  } catch (error) {
    return handle(res, error, 'POST /admin/marketing/posts/:id/actions/:action');
  }
});

/** POST /posts/:id/variants/:channel/published — „opublikowałem” (etap 1: po skopiowaniu). */
adminMarketingApi.post('/posts/:id/variants/:channel/published', async (req, res) => {
  const id = parseId(req.params.id);
  const channel = req.params.channel;
  if (!id || !isChannel(channel)) return res.status(404).json(fail('api.marketing.postNotFound'));
  const parsed = marketingPublishedSchema.safeParse(req.body ?? {});
  if (!parsed.success) return badRequest(res, parsed.error);
  try {
    const result = await mark_variant_published(id, channel, parsed.data.url ?? null);
    if (result === 'notFound') return res.status(404).json(fail('api.marketing.postNotFound'));
    if (result === 'notApproved') return res.status(409).json(fail('api.marketing.notApproved'));
    return sendPost(res, id, 'api.marketing.published');
  } catch (error) {
    return handle(res, error, 'POST /admin/marketing/posts/:id/variants/:channel/published');
  }
});

// ---------------------------------------------------------------- grupy

adminMarketingApi.get('/groups', async (_req, res) => {
  try {
    return res.json(ok('', await list_marketing_groups()));
  } catch (error) {
    return handle(res, error, 'GET /admin/marketing/groups');
  }
});

adminMarketingApi.post('/groups', async (req, res) => {
  const parsed = marketingGroupSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  try {
    const id = await create_marketing_group(parsed.data);
    return res.status(201).json(ok('api.marketing.groupSaved', { id }));
  } catch (error) {
    return handle(res, error, 'POST /admin/marketing/groups');
  }
});

adminMarketingApi.put('/groups/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.marketing.groupNotFound'));
  const parsed = marketingGroupSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  try {
    if (!(await update_marketing_group(id, parsed.data))) return res.status(404).json(fail('api.marketing.groupNotFound'));
    return res.json(ok('api.marketing.groupSaved'));
  } catch (error) {
    return handle(res, error, 'PUT /admin/marketing/groups/:id');
  }
});

adminMarketingApi.delete('/groups/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.marketing.groupNotFound'));
  try {
    if (!(await delete_marketing_group(id))) return res.status(404).json(fail('api.marketing.groupNotFound'));
    return res.json(ok('api.marketing.groupDeleted'));
  } catch (error) {
    return handle(res, error, 'DELETE /admin/marketing/groups/:id');
  }
});

// ---------------------------------------------------------------- asystent odpowiedzi

/** POST /replies/generate — 3 propozycje komentarza (treść cudzego posta NIE jest zapisywana). */
adminMarketingApi.post('/replies/generate', async (req, res) => {
  const parsed = replyGenerateSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  try {
    return res.json(ok('', await generateReplies(parsed.data)));
  } catch (error) {
    return handle(res, error, 'POST /admin/marketing/replies/generate');
  }
});

adminMarketingApi.get('/replies', async (_req, res) => {
  try {
    return res.json(ok('', await list_marketing_replies()));
  } catch (error) {
    return handle(res, error, 'GET /admin/marketing/replies');
  }
});

adminMarketingApi.post('/replies', async (req: Request, res) => {
  const parsed = replySaveSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  try {
    const id = await save_marketing_reply(parsed.data, req.user!.id);
    return res.status(201).json(ok('api.marketing.replySaved', { id }));
  } catch (error) {
    return handle(res, error, 'POST /admin/marketing/replies');
  }
});

adminMarketingApi.delete('/replies/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json(fail('api.marketing.replyNotFound'));
  try {
    if (!(await delete_marketing_reply(id))) return res.status(404).json(fail('api.marketing.replyNotFound'));
    return res.json(ok('api.marketing.replyDeleted'));
  } catch (error) {
    return handle(res, error, 'DELETE /admin/marketing/replies/:id');
  }
});
