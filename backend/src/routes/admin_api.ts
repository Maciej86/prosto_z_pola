import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { env } from '../config/env.js';
import { decodeCursor } from '../lib/cursor.js';
import { writeAudit } from '../lib/audit.js';
import { adminMessageBodySchema, updateOfferSchema, createEventSchema, resolveReportsSchema, createBroadcastSchema } from '../config/schemas.js';
import { create_broadcast } from '../query/broadcasts/create_broadcast.js';
import { list_broadcasts_admin } from '../query/broadcasts/list_broadcasts_admin.js';
import { delete_broadcast } from '../query/broadcasts/delete_broadcast.js';
import { list_all_events, type EventVisibilityFilter } from '../query/admin_moderation/list_all_events.js';
import { admin_get_event } from '../query/admin_moderation/admin_get_event.js';
import { admin_update_event } from '../query/admin_moderation/admin_update_event.js';
import { moderate_hide_event, moderate_restore_event } from '../query/admin_moderation/moderate_event.js';
import { admin_delete_event } from '../query/admin_moderation/admin_delete_event.js';
import { validationFields } from '../lib/validation.js';
import { list_all_offers, type OfferStatusFilter } from '../query/admin_moderation/list_all_offers.js';
import { admin_get_offer } from '../query/admin_moderation/admin_get_offer.js';
import { admin_update_offer } from '../query/admin_moderation/admin_update_offer.js';
import { moderate_hide_offer, moderate_restore_offer } from '../query/admin_moderation/moderate_offer.js';
import { admin_delete_offer } from '../query/admin_moderation/admin_delete_offer.js';
import { buildModerationNotice, buildReviewHideNotice } from '../query/admin_moderation/moderation_notice.js';
import { list_all_reviews, type ReviewVisibilityFilter } from '../query/admin_moderation/list_all_reviews.js';
import { moderate_hide_review, moderate_restore_review } from '../query/admin_moderation/moderate_review.js';
import { admin_delete_reviews } from '../query/admin_moderation/admin_delete_reviews.js';
import { deleteReviewsSchema } from '../config/schemas.js';
import { list_reports_grouped, type ReportStatusFilter } from '../query/reports/list_reports_grouped.js';
import { list_reports_for_content } from '../query/reports/list_reports_for_content.js';
import { resolve_reports } from '../query/reports/resolve_reports.js';
import { count_open_report_groups } from '../query/reports/count_open_report_groups.js';
import { list_admin_conversations } from '../query/admin_messages/list_admin_conversations.js';
import { get_admin_thread } from '../query/admin_messages/get_admin_thread.js';
import { send_admin_message } from '../query/admin_messages/send_admin_message.js';
import { list_admin_mentionable_offers } from '../query/admin_messages/list_admin_mentionable_offers.js';
import { get_admin_me } from '../query/admin/get_admin_me.js';
import { delete_account } from '../query/users/delete_account.js';
import { list_users, type AdminUserRoleFilter } from '../query/admin/list_users.js';
import { block_user } from '../query/admin/block_user.js';
import { unblock_user } from '../query/admin/unblock_user.js';
import { promote_user } from '../query/admin/promote_user.js';
import { demote_user } from '../query/admin/demote_user.js';
import { count_admins } from '../query/admin/count_admins.js';
import { selfGuard, lastAdminGuard } from '../query/admin/guards.js';
import { pool } from '../db/pool.js';
import { list_audit_log } from '../query/admin/list_audit_log.js';
import { getStatsSummary } from '../query/admin/stats/summary.js';
import { getStatsTrends, toStatsPeriod } from '../query/admin/stats/trends.js';
import { getAnalyticsReport } from '../query/admin/analytics/report.js';

/**
 * Router panelu administratora. KAŻDA trasa wymaga zalogowanego admina
 * (`requireAuth` + `requireAdmin`). Na etapie Fundamentu jedyny endpoint to
 * `GET /me` — potwierdza dostęp i służy do testu łańcucha strażników.
 */
export const adminApi = Router();

const adminOnly = [requireAuth, requireAdmin];

const parseId = (raw: string): number | null => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const ROLE_FILTERS = new Set<AdminUserRoleFilter>(['all', 'farmer', 'customer', 'admin', 'blocked']);
const roleFilterOf = (raw: unknown): AdminUserRoleFilter =>
  typeof raw === 'string' && ROLE_FILTERS.has(raw as AdminUserRoleFilter) ? (raw as AdminUserRoleFilter) : 'all';

/** GET /api/admin/users — lista użytkowników (filtr roli + szukajka), paginacja kursorowa. */
adminApi.get('/users', ...adminOnly, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const limit = Number(req.query.limit) || 20;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const page = await list_users(roleFilterOf(req.query.role), q, cursor, limit);
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/users', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** Wspólny wykonawca akcji zwracającej AdminActionResult + audyt. */
const runUserAction = async (
  res: import('express').Response,
  result: { error: string | null },
  okMessage: string,
) => {
  if (result.error) return res.status(400).json(fail(result.error));
  return res.json(ok(okMessage));
};

adminApi.post('/users/:id/block', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const result = await block_user(req.user!.id, id);
    if (!result.error) {
      await writeAudit({ userId: req.user!.id, userEmail: null, action: 'block_user',
        entityType: 'user', entityId: id, ip: req.ip, userAgent: req.get('user-agent') });
    }
    return runUserAction(res, result, 'api.admin.userBlocked');
  } catch (error) {
    logger.error('Błąd POST /admin/users/:id/block', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.post('/users/:id/unblock', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const result = await unblock_user(req.user!.id, id);
    if (!result.error) {
      await writeAudit({ userId: req.user!.id, userEmail: null, action: 'unblock_user',
        entityType: 'user', entityId: id, ip: req.ip, userAgent: req.get('user-agent') });
    }
    return runUserAction(res, result, 'api.admin.userUnblocked');
  } catch (error) {
    logger.error('Błąd POST /admin/users/:id/unblock', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.post('/users/:id/promote', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const result = await promote_user(req.user!.id, id);
    if (!result.error) {
      await writeAudit({ userId: req.user!.id, userEmail: null, action: 'promote_to_admin',
        entityType: 'user', entityId: id, ip: req.ip, userAgent: req.get('user-agent') });
    }
    return runUserAction(res, result, 'api.admin.userPromoted');
  } catch (error) {
    logger.error('Błąd POST /admin/users/:id/promote', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.post('/users/:id/demote', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const result = await demote_user(req.user!.id, id);
    if (!result.error) {
      await writeAudit({ userId: req.user!.id, userEmail: null, action: 'demote_from_admin',
        entityType: 'user', entityId: id, ip: req.ip, userAgent: req.get('user-agent') });
    }
    return runUserAction(res, result, 'api.admin.userDemoted');
  } catch (error) {
    logger.error('Błąd POST /admin/users/:id/demote', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** DELETE /api/admin/users/:id — trwałe usunięcie konta (jak samodzielne, ale przez admina). */
adminApi.delete('/users/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const selfErr = selfGuard(req.user!.id, id);
    if (selfErr) return res.status(400).json(fail(selfErr));

    // Guard „ostatniego admina" i samo usunięcie w JEDNEJ transakcji: blokady (FOR UPDATE na
    // wierszu targetu oraz na wierszach adminów w count_admins) trzymają się aż do commitu,
    // więc dwie równoległe operacje nie zejdą wspólnie poniżej ostatniego admina, a między
    // sprawdzeniem a usunięciem nie ma okna wyścigu (delete_account dołącza do tej transakcji).
    const conn = await pool.getConnection();
    let targetEmail: string | null = null;
    try {
      await conn.beginTransaction();
      const [rows] = await conn.execute<import('mysql2').RowDataPacket[]>(
        `SELECT role, email FROM users WHERE id = :id FOR UPDATE`,
        { id },
      );
      const r = rows[0] as { role: string; email: string } | undefined;
      if (!r) { await conn.rollback(); return res.status(400).json(fail('api.admin.userNotFound')); }
      const lastErr = lastAdminGuard(r.role, await count_admins(conn));
      if (lastErr) { await conn.rollback(); return res.status(400).json(fail(lastErr)); }
      targetEmail = r.email;
      await delete_account(id, conn);
      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    // Audyt PO udanym usunięciu (e-mail targetu złapany przed kasowaniem). Wpis ma user_id =
    // admina, więc anonimizacja audytu w delete_account (po user_id targetu) go nie dotyczy;
    // gdyby usunięcie się nie powiodło, transakcja rollbackuje i tu nie dojdziemy — bez sierot.
    try {
      await writeAudit({ userId: req.user!.id, userEmail: null, action: 'account_delete',
        entityType: 'user', entityId: id, dataBefore: { email: targetEmail },
        ip: req.ip, userAgent: req.get('user-agent') });
    } catch (auditErr) {
      logger.error('Nie udało się zapisać audytu usunięcia (admin)', { err: auditErr, id });
    }

    const dir = path.join(env.uploadDir, String(id));
    fs.rm(dir, { recursive: true, force: true }).catch((err) =>
      logger.error('Nie udało się usunąć katalogu uploadu usera (admin)', { err, id, dir }));

    return res.json(ok('api.admin.userDeleted'));
  } catch (error) {
    logger.error('Błąd DELETE /admin/users/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.get('/conversations', ...adminOnly, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const limit = Number(req.query.limit) || 20;
    return res.json(ok('', await list_admin_conversations(cursor, limit)));
  } catch (error) {
    logger.error('Błąd GET /admin/conversations', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.get('/conversations/:userId/messages', ...adminOnly, async (req, res) => {
  try {
    const userId = parseId(req.params.userId);
    if (userId === null) return res.status(400).json(fail('api.validation.failed'));
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const page = await get_admin_thread(userId, 'admin', cursor, Number(req.query.limit) || 30);
    if (!page) return res.status(404).json(fail('api.messages.conversationNotFound'));
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/conversations/:userId/messages', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.post('/conversations/:userId/messages', ...adminOnly, async (req, res) => {
  try {
    const userId = parseId(req.params.userId);
    if (userId === null) return res.status(400).json(fail('api.validation.failed'));
    const parsed = adminMessageBodySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const envelope = await send_admin_message(userId, parsed.data.body, {
      adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent'),
    });
    return res.status(envelope.error ? 400 : 201).json(envelope);
  } catch (error) {
    logger.error('Błąd POST /admin/conversations/:userId/messages', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/admin/conversations/:userId/offers — aktywne oferty rolnika-odbiorcy do `@`. */
adminApi.get('/conversations/:userId/offers', ...adminOnly, async (req, res) => {
  try {
    const userId = parseId(req.params.userId);
    if (userId === null) return res.status(400).json(fail('api.validation.failed'));
    return res.json(ok('', await list_admin_mentionable_offers(userId)));
  } catch (error) {
    logger.error('Błąd GET /admin/conversations/:userId/offers', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/admin/me — podstawowe dane zalogowanego admina. */
adminApi.get('/me', ...adminOnly, async (req, res) => {
  try {
    const me = await get_admin_me(req.user!.id);
    if (!me) return res.status(404).json(fail('api.admin.notFound'));
    return res.json(ok('', me));
  } catch (error) {
    logger.error('Błąd GET /admin/me', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

// ---------------------------------------------------------------------------
// Moderacja ofert
// ---------------------------------------------------------------------------

const OFFER_STATUSES = new Set<OfferStatusFilter>(['all', 'draft', 'scheduled', 'active', 'archived', 'finished']);
const offerStatusOf = (raw: unknown): OfferStatusFilter =>
  typeof raw === 'string' && OFFER_STATUSES.has(raw as OfferStatusFilter) ? (raw as OfferStatusFilter) : 'all';

/** Powiadomienie właściciela oferty przez kanał Rozmowy z administracją. */
const notifyOwner = async (req: import('express').Request, ownerId: number, body: string) => {
  try {
    await send_admin_message(ownerId, body, {
      adminId: req.user!.id,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
  } catch (err) {
    logger.error('Nie udało się wysłać powiadomienia do właściciela oferty', { err, ownerId });
  }
};

/** GET /api/admin/offers — lista ofert (filtr status, q, kursor). */
adminApi.get('/offers', ...adminOnly, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const page = await list_all_offers(offerStatusOf(req.query.status), q, cursor, Number(req.query.limit) || 20);
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/offers', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/admin/offers/:id — pojedyncza oferta do formularza edycji admina (bez guardu właściciela). */
adminApi.get('/offers/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const offer = await admin_get_offer(id);
    if (!offer) return res.status(404).json(fail('api.offers.notFound'));
    return res.json(ok('', offer));
  } catch (error) {
    logger.error('Błąd GET /admin/offers/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/admin/offers/:id — edycja oferty przez admina + powiadomienie właściciela. */
adminApi.patch('/offers/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const parsed = updateOfferSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await admin_update_offer(id, parsed.data, {
      adminId: req.user!.id,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    if (env.error) return res.status(400).json(env);
    // admin_update_offer zwraca tylko {id} — meta dociągamy osobnym SELECT
    const [metaRows] = await pool.execute<import('mysql2').RowDataPacket[]>(
      `SELECT seller_id AS sellerId, title FROM offers WHERE id = :id`,
      { id },
    );
    const meta = metaRows[0] as { sellerId: number; title: string } | undefined;
    if (meta) await notifyOwner(req, meta.sellerId, buildModerationNotice('edit', 'offer', meta.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd PATCH /admin/offers/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/offers/:id/hide — ukrycie oferty + powiadomienie właściciela. */
adminApi.post('/offers/:id/hide', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await moderate_hide_offer(id, {
      adminId: req.user!.id,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    await notifyOwner(req, env.data.sellerId, buildModerationNotice('hide', 'offer', env.data.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/offers/:id/hide', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/offers/:id/restore — przywrócenie oferty + powiadomienie właściciela. */
adminApi.post('/offers/:id/restore', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await moderate_restore_offer(id, {
      adminId: req.user!.id,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    await notifyOwner(req, env.data.sellerId, buildModerationNotice('restore', 'offer', env.data.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/offers/:id/restore', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** DELETE /api/admin/offers/:id — usunięcie oferty przez admina + powiadomienie właściciela. */
adminApi.delete('/offers/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await admin_delete_offer(id, {
      adminId: req.user!.id,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    await notifyOwner(req, env.data.sellerId, buildModerationNotice('delete', 'offer', env.data.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd DELETE /admin/offers/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

// ---------------------------------------------------------------------------
// Moderacja wydarzeń
// ---------------------------------------------------------------------------

const EVENT_VISIBILITY = new Set<EventVisibilityFilter>(['all', 'visible', 'hidden', 'moderated']);
const eventVisibilityOf = (raw: unknown): EventVisibilityFilter =>
  typeof raw === 'string' && EVENT_VISIBILITY.has(raw as EventVisibilityFilter) ? (raw as EventVisibilityFilter) : 'all';

/** GET /api/admin/events — lista wydarzeń (filtr widoczności, q, kursor). */
adminApi.get('/events', ...adminOnly, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const page = await list_all_events(eventVisibilityOf(req.query.visibility), q, cursor, Number(req.query.limit) || 20);
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/events', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/admin/events/:id — pojedyncze wydarzenie do formularza edycji admina. */
adminApi.get('/events/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const event = await admin_get_event(id);
    if (!event) return res.status(404).json(fail('api.events.notFound'));
    return res.json(ok('', event));
  } catch (error) {
    logger.error('Błąd GET /admin/events/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/admin/events/:id — edycja wydarzenia przez admina + powiadomienie właściciela. */
adminApi.patch('/events/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const parsed = createEventSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await admin_update_event(id, parsed.data, {
      adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent'),
    });
    if (env.error) return res.status(400).json(env);
    const [metaRows] = await pool.execute<import('mysql2').RowDataPacket[]>(
      `SELECT organizer_id AS organizerId, title FROM events WHERE id = :id`, { id },
    );
    const meta = metaRows[0] as { organizerId: number; title: string } | undefined;
    if (meta) await notifyOwner(req, meta.organizerId, buildModerationNotice('edit', 'event', meta.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd PATCH /admin/events/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/events/:id/hide — ukrycie wydarzenia + powiadomienie. */
adminApi.post('/events/:id/hide', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await moderate_hide_event(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    await notifyOwner(req, env.data.organizerId, buildModerationNotice('hide', 'event', env.data.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/events/:id/hide', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/events/:id/restore — przywrócenie wydarzenia + powiadomienie. */
adminApi.post('/events/:id/restore', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await moderate_restore_event(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    await notifyOwner(req, env.data.organizerId, buildModerationNotice('restore', 'event', env.data.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/events/:id/restore', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** DELETE /api/admin/events/:id — usunięcie wydarzenia + powiadomienie. */
adminApi.delete('/events/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await admin_delete_event(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    await notifyOwner(req, env.data.organizerId, buildModerationNotice('delete', 'event', env.data.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd DELETE /admin/events/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

// ---------------------------------------------------------------------------
// Moderacja opinii
// ---------------------------------------------------------------------------

const REVIEW_VISIBILITY = new Set<ReviewVisibilityFilter>(['all', 'visible', 'hidden']);

/** GET /api/admin/reviews — lista opinii do moderacji (filtr widoczności + szukajka + kursor). */
adminApi.get('/reviews', ...adminOnly, async (req, res) => {
  try {
    const vRaw = typeof req.query.visibility === 'string' ? req.query.visibility : 'all';
    const visibility = (REVIEW_VISIBILITY.has(vRaw as ReviewVisibilityFilter) ? vRaw : 'all') as ReviewVisibilityFilter;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const page = await list_all_reviews(visibility, q, cursor, Number(req.query.limit) || 20);
    return res.json(ok('', page)); // pusty klucz message — jak GET /offers, /events
  } catch (error) {
    logger.error('Błąd GET /admin/reviews', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/reviews/:id/hide — ukrycie opinii + powiadomienie autora (jeśli istnieje). */
adminApi.post('/reviews/:id/hide', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await moderate_hide_review(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    if (env.data.authorId !== null) {
      await notifyOwner(req, env.data.authorId, buildReviewHideNotice(env.data.farmName, reason));
    }
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/reviews/:id/hide', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/reviews/:id/restore — przywrócenie opinii (bez powiadomienia). */
adminApi.post('/reviews/:id/restore', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const env = await moderate_restore_review(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/reviews/:id/restore', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/reviews/delete — twarde usunięcie opinii (pojedyncze/masowe, bez powiadomienia). */
adminApi.post('/reviews/delete', ...adminOnly, async (req, res) => {
  try {
    const parsed = deleteReviewsSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const env = await admin_delete_reviews(parsed.data.ids, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error) return res.status(400).json(env);
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/reviews/delete', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

// ---------------------------------------------------------------------------
// Zgłoszenia treści
// ---------------------------------------------------------------------------

const REPORT_STATUS = new Set<ReportStatusFilter>(['open', 'resolved', 'dismissed', 'all']);
const REPORT_TYPES = new Set(['offer', 'event', 'review']);

/** GET /api/admin/reports/open-count — liczba otwartych grup (plakietka). UWAGA: przed '/:contentType/:contentId'. */
adminApi.get('/reports/open-count', ...adminOnly, async (_req, res) => {
  try {
    const count = await count_open_report_groups();
    return res.json(ok('', { count }));
  } catch (error) {
    logger.error('Błąd GET /admin/reports/open-count', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/admin/reports — grupowana kolejka zgłoszeń. */
adminApi.get('/reports', ...adminOnly, async (req, res) => {
  try {
    const sRaw = typeof req.query.status === 'string' ? req.query.status : 'open';
    const status = (REPORT_STATUS.has(sRaw as ReportStatusFilter) ? sRaw : 'open') as ReportStatusFilter;
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const page = await list_reports_grouped(status, cursor, Number(req.query.limit) || 20);
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/reports', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/admin/reports/:contentType/:contentId — zgłoszenia grupy (rozwinięcie). */
adminApi.get('/reports/:contentType/:contentId', ...adminOnly, async (req, res) => {
  try {
    const { contentType } = req.params;
    const contentId = parseId(req.params.contentId);
    if (!REPORT_TYPES.has(contentType) || contentId === null) {
      return res.status(400).json(fail('api.validation.failed'));
    }
    const rows = await list_reports_for_content(contentType as 'offer' | 'event' | 'review', contentId);
    return res.json(ok('', rows));
  } catch (error) {
    logger.error('Błąd GET /admin/reports/:type/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/reports/resolve — ręczne domknięcie grupy zgłoszeń. */
adminApi.post('/reports/resolve', ...adminOnly, async (req, res) => {
  try {
    const parsed = resolveReportsSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const { contentType, contentId, status } = parsed.data;
    const env = await resolve_reports(contentType, contentId, status, req.user!.id);
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/reports/resolve', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

// ---------------------------------------------------------------------------
// Wiadomości systemowe (broadcast ogłoszeń)
// ---------------------------------------------------------------------------

/** POST /api/admin/broadcasts — rozesłanie ogłoszenia do grupy ról. */
adminApi.post('/broadcasts', ...adminOnly, async (req, res) => {
  try {
    const parsed = createBroadcastSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const env = await create_broadcast(parsed.data, {
      adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent'),
    });
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/broadcasts', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/admin/broadcasts — historia wysłanych ogłoszeń. */
adminApi.get('/broadcasts', ...adminOnly, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const page = await list_broadcasts_admin(cursor, Number(req.query.limit) || 20);
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/broadcasts', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** DELETE /api/admin/broadcasts/:id — twarde usunięcie ogłoszenia. */
adminApi.delete('/broadcasts/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const env = await delete_broadcast(id, {
      adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent'),
    });
    if (env.error) return res.status(404).json(env);
    return res.json(env);
  } catch (error) {
    logger.error('Błąd DELETE /admin/broadcasts/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

// ---------------------------------------------------------------------------
// Audit log (podgląd — read-only)
// ---------------------------------------------------------------------------

const AUDIT_ACTIONS = new Set([
  'create', 'update', 'archive', 'restore', 'publish', 'hard_delete',
  'login', 'logout', 'register', 'email_verify_sent', 'email_verified', 'email_verify_resent',
  'password_reset_requested', 'password_reset', 'password_change', 'account_delete',
  'block_user', 'unblock_user', 'promote_to_admin', 'demote_from_admin', 'admin_message',
  'moderate_hide', 'moderate_restore', 'admin_edit', 'broadcast',
]);
const AUDIT_ENTITY_TYPES = new Set(['offer', 'event', 'review', 'user', 'broadcast', 'message', 'reservation', 'photo']);

/** Zwraca string z query tylko gdy należy do dozwolonego zbioru, inaczej undefined. */
const oneOf = (raw: unknown, allowed: Set<string>): string | undefined =>
  typeof raw === 'string' && allowed.has(raw) ? raw : undefined;
/** Parsuje datę ISO z query; undefined gdy brak/niepoprawna. */
const dateOf = (raw: unknown): Date | undefined => {
  if (typeof raw !== 'string') return undefined;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

/** GET /api/admin/audit — przeglądarka audit logu z filtrami. */
adminApi.get('/audit', ...adminOnly, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const page = await list_audit_log(
      {
        action: oneOf(req.query.action, AUDIT_ACTIONS),
        entityType: oneOf(req.query.entityType, AUDIT_ENTITY_TYPES),
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        from: dateOf(req.query.from),
        to: dateOf(req.query.to),
      },
      cursor,
      Number(req.query.limit) || 20,
    );
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/audit', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

// ---------------------------------------------------------------------------
// Statystyki (read-only)
// ---------------------------------------------------------------------------

/** GET /api/admin/stats/summary — zbiorcze liczby „stan teraz". */
adminApi.get('/stats/summary', ...adminOnly, async (_req, res) => {
  try {
    const summary = await getStatsSummary();
    return res.json(ok('', summary));
  } catch (error) {
    logger.error('Błąd GET /admin/stats/summary', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/admin/stats/trends?days=7|30|90 — dzienne trendy (domyślnie 30). */
adminApi.get('/stats/trends', ...adminOnly, async (req, res) => {
  try {
    const trends = await getStatsTrends(toStatsPeriod(req.query.days));
    return res.json(ok('', trends));
  } catch (error) {
    logger.error('Błąd GET /admin/stats/trends', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

// ---------------------------------------------------------------------------
// Analityka zdarzeń (read-only) — dane z track() (tabela analytics_events)
// ---------------------------------------------------------------------------

/** GET /api/admin/analytics?days=7|30|90 — raport: dzienny ruch, zdarzenia, UTM, lejek. */
adminApi.get('/analytics', ...adminOnly, async (req, res) => {
  try {
    const report = await getAnalyticsReport(toStatsPeriod(req.query.days));
    return res.json(ok('', report));
  } catch (error) {
    logger.error('Błąd GET /admin/analytics', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
