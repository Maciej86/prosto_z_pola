import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { env } from '../config/env.js';
import { decodeCursor } from '../lib/cursor.js';
import { writeAudit } from '../lib/audit.js';
import { adminMessageBodySchema } from '../config/schemas.js';
import { validationFields } from '../lib/validation.js';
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
