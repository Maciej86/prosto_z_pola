import { Router } from 'express';
import { requireAuth, forbidAdmin } from '../middleware/require-auth.js';
import { decodeCursor } from '../lib/cursor.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { validationFields } from '../lib/validation.js';
import { sendMessageSchema, adminMessageBodySchema } from '../config/schemas.js';
import { send_message } from '../query/messages/send_message.js';
import { get_admin_thread } from '../query/admin_messages/get_admin_thread.js';
import { reply_to_admin } from '../query/admin_messages/reply_to_admin.js';
import { has_admin_thread } from '../query/admin_messages/get_user_admin_thread_id.js';
import { list_conversations } from '../query/messages/list_conversations.js';
import { get_messages } from '../query/messages/get_messages.js';
import { get_conversation_meta } from '../query/messages/get_conversation_meta.js';
import { unread_count } from '../query/messages/unread_count.js';
import { list_mentionable_offers } from '../query/messages/list_mentionable_offers.js';

/** Trasy wiadomości. Wszystko wymaga logowania (per-trasa requireAuth). */
export const messagesApi = Router();

/** POST /api/messages — wyślij (z oferty: {offerId,body}; z panelu: {conversationId,body}). */
messagesApi.post('/', requireAuth, forbidAdmin, async (req, res) => {
  try {
    const result = sendMessageSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }
    const envelope = await send_message(result.data, {
      senderId: req.user!.id,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(envelope.error ? 400 : 201).json(envelope);
  } catch (error) {
    logger.error('Błąd POST /messages', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/messages/unread-count — licznik do plakietki. */
messagesApi.get('/unread-count', requireAuth, async (req, res) => {
  try {
    res.json(ok('', { count: await unread_count(req.user!.id) }));
  } catch (error) {
    logger.error('Błąd GET /messages/unread-count', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/messages/conversations — moja lista czatów. */
messagesApi.get('/conversations', requireAuth, async (req, res) => {
  try {
    res.json(ok('', await list_conversations(req.user!.id)));
  } catch (error) {
    logger.error('Błąd GET /messages/conversations', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/messages/conversations/:id — metadane wątku (tożsamość rozmówcy). */
messagesApi.get('/conversations/:id', requireAuth, async (req, res) => {
  try {
    const meta = await get_conversation_meta(Number(req.params.id), req.user!.id);
    if (!meta) return res.status(404).json(fail('api.messages.conversationNotFound'));
    res.json(ok('', meta));
  } catch (error) {
    logger.error('Błąd GET /messages/conversations/:id', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/messages/conversations/:id/messages — historia + oznaczenie przeczytania. */
messagesApi.get('/conversations/:id/messages', requireAuth, async (req, res) => {
  try {
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const limit = Number(req.query.limit) || 30;
    const page = await get_messages(Number(req.params.id), req.user!.id, cursor, limit);
    if (!page) return res.status(404).json(fail('api.messages.conversationNotFound'));
    res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /messages/conversations/:id/messages', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/messages/conversations/:id/offers — aktywne oferty rolnika do `@`. */
messagesApi.get('/conversations/:id/offers', requireAuth, async (req, res) => {
  try {
    const offers = await list_mentionable_offers(Number(req.params.id), req.user!.id);
    if (!offers) return res.status(404).json(fail('api.messages.conversationNotFound'));
    res.json(ok('', offers));
  } catch (error) {
    logger.error('Błąd GET /messages/conversations/:id/offers', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

messagesApi.get('/admin-thread', requireAuth, forbidAdmin, async (req, res) => {
  try {
    return res.json(ok('', { exists: await has_admin_thread(req.user!.id) }));
  } catch (error) {
    logger.error('Błąd GET /messages/admin-thread', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

messagesApi.get('/admin-thread/messages', requireAuth, forbidAdmin, async (req, res) => {
  try {
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const page = await get_admin_thread(req.user!.id, 'user', cursor, Number(req.query.limit) || 30);
    if (!page) return res.status(404).json(fail('api.messages.conversationNotFound'));
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /messages/admin-thread/messages', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

messagesApi.post('/admin-thread', requireAuth, forbidAdmin, async (req, res) => {
  try {
    const parsed = adminMessageBodySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const envelope = await reply_to_admin(req.user!.id, parsed.data.body);
    return res.status(envelope.error ? 400 : 201).json(envelope);
  } catch (error) {
    logger.error('Błąd POST /messages/admin-thread', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
