import path from 'node:path';
import { promises as fs } from 'node:fs';
import { Router } from 'express';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { ok, fail } from '../lib/response.js';
import { validationFields } from '../lib/validation.js';
import { logger } from '../lib/logger.js';
import { writeAudit } from '../lib/audit.js';
import { createToken } from '../lib/tokens.js';
import { signAccessToken } from '../lib/jwt.js';
import { setRefreshCookie, clearRefreshCookie } from '../lib/auth-cookie.js';
import { isOwnedPhotoUrl, deletePhotoFiles } from '../lib/offer-image.js';
import { requireAuth, requireFarmer } from '../middleware/require-auth.js';
import { get_farmer_overview } from '../query/account/get_farmer_overview.js';
import { updateProfileSchema, changePasswordSchema, deleteAccountSchema } from '../config/schemas.js';
import { pool } from '../db/pool.js';
import { get_account } from '../query/users/get_account.js';
import { get_user_auth } from '../query/users/get_user_auth.js';
import { update_profile } from '../query/users/update_profile.js';
import { delete_account } from '../query/users/delete_account.js';
import { issue_refresh_token } from '../query/auth/issue_refresh_token.js';
import { revoke_all_user_sessions } from '../query/auth/revoke_all_user_sessions.js';
import type { PublicUser } from '../lib/user.js';

/** Trasy ustawień konta — dla każdego zalogowanego usera (nie tylko rolnik). */
const router = Router();

// Wszystkie trasy za autoryzacją — brak tokenu = 401.
router.use(requireAuth);

/** GET /api/account/overview — skróty liczbowe panelu (tylko rolnik). */
router.get('/overview', requireFarmer, async (req, res) => {
  try {
    res.json(ok('', await get_farmer_overview(req.user!.id)));
  } catch (error) {
    logger.error('Błąd GET /account/overview', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/**
 * GET /api/account — dane profilu zalogowanego usera do formularza ustawień.
 * Zwraca email, displayName, farmName, avatarUrl, bio.
 */
router.get('/', async (req, res) => {
  try {
    const userId = req.user!.id;
    const data = await get_account(userId);
    if (!data) return res.status(404).json(fail('api.account.notFound'));
    res.json(ok('api.account.loaded', data));
  } catch (error) {
    logger.error('Błąd trasy GET /account', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/**
 * PATCH /api/account/profile — zmiana danych profilu (nick, farmName, bio, avatar).
 * Sprawdza własność awatara, unikalność nicku; usuwa stary plik awatara best-effort.
 */
router.patch('/profile', async (req, res) => {
  try {
    const userId = req.user!.id;

    const result = updateProfileSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }

    const input = result.data;

    // Jeśli wysłano avatarUrl, sprawdź czy URL należy do tego usera.
    if (input.avatarUrl && !isOwnedPhotoUrl(input.avatarUrl, userId)) {
      return res.status(400).json(fail('api.account.photoOwnership'));
    }

    // Pobierz bieżące dane (potrzebne do audytu i ewentualnego usunięcia starego awatara).
    const before = await get_account(userId);
    if (!before) return res.status(404).json(fail('api.account.notFound'));

    const updateResult = await update_profile(userId, {
      displayName: input.displayName,
      farmName: input.farmName ?? null,
      bio: input.bio ?? null,
      avatarUrl: input.avatarUrl ?? null,
    });

    if (!updateResult.ok) {
      const status = updateResult.messageKey === 'api.account.displayNameTaken' ? 409 : 400;
      return res.status(status).json(fail(updateResult.messageKey));
    }

    // Jeśli awatar się zmienił i stary istniał — usuń stare pliki (best-effort).
    if (before.avatarUrl && before.avatarUrl !== (input.avatarUrl ?? null)) {
      deletePhotoFiles(before.avatarUrl).catch((err) =>
        logger.error('Nie udało się usunąć starego awatara', { err, url: before.avatarUrl }),
      );
    }

    try {
      await writeAudit({
        userId,
        userEmail: before.email,
        action: 'update',
        entityType: 'user',
        entityId: userId,
        dataBefore: before,
        dataAfter: updateResult.data,
        ip: req.ip,
        userAgent: req.get('user-agent'),
      });
    } catch (auditErr) {
      logger.error('Nie udało się zapisać audytu zmiany profilu', { err: auditErr, userId });
    }

    const publicUser: PublicUser = {
      id: req.user!.id,
      role: req.user!.role,
      email: updateResult.data.email,
      displayName: updateResult.data.displayName,
      farmName: updateResult.data.farmName,
      avatarUrl: updateResult.data.avatarUrl,
    };
    res.json(ok('api.account.profileSaved', publicUser));
  } catch (error) {
    logger.error('Błąd trasy PATCH /account/profile', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/**
 * PATCH /api/account/password — zmiana hasła. Weryfikuje bieżące hasło (front pilnuje też
 * zgodności dwóch pól na nowe). Unieważnia wszystkie sesje, wydaje nowy refresh + access token.
 * Wzorzec identyczny z /login: createToken → issue_refresh_token → setRefreshCookie → signAccessToken.
 */
router.patch('/password', async (req, res) => {
  try {
    const userId = req.user!.id;

    const result = changePasswordSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }

    const auth = await get_user_auth(userId);
    if (!auth) return res.status(404).json(fail('api.account.notFound'));

    const passwordOk = await bcrypt.compare(result.data.currentPassword, auth.passwordHash);
    if (!passwordOk) {
      return res.status(400).json(fail('api.account.wrongPassword'));
    }

    const newHash = await bcrypt.hash(result.data.newPassword, env.bcryptRounds);

    // Zmiana hasła + unieważnienie sesji atomicznie (race-safe — patrz revoke_all_user_sessions).
    // Oba operacje na tym samym conn, żeby nowe hasło i revoke były w jednej transakcji.
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.execute(
        `UPDATE users SET password_hash = :passwordHash WHERE id = :userId`,
        { passwordHash: newHash, userId },
      );
      await revoke_all_user_sessions(conn, userId);
      await conn.commit();
    } catch (dbErr) {
      await conn.rollback();
      throw dbErr;
    } finally {
      conn.release();
    }

    // Wydaj nową sesję (odwzorowanie login: createToken → issue_refresh_token → setRefreshCookie + signAccessToken).
    const { raw, hash } = createToken();
    await issue_refresh_token({
      userId,
      tokenHash: hash,
      ttlDays: env.auth.refreshTtlDays,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });

    const accessToken = signAccessToken({ sub: userId, role: req.user!.role });
    setRefreshCookie(res, raw);

    try {
      await writeAudit({
        userId,
        userEmail: auth.email,
        action: 'password_change',
        entityType: 'user',
        entityId: userId,
        ip: req.ip,
        userAgent: req.get('user-agent'),
      });
    } catch (auditErr) {
      logger.error('Nie udało się zapisać audytu zmiany hasła', { err: auditErr, userId });
    }

    res.json(ok('api.account.passwordChanged', { accessToken }));
  } catch (error) {
    logger.error('Błąd trasy PATCH /account/password', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/**
 * DELETE /api/account — trwałe usunięcie konta.
 * Weryfikuje hasło, zapisuje audyt (email anonimizowany), kasuje usera z bazy
 * i folder plików z dysku (best-effort), czyści ciasteczko refresh.
 */
router.delete('/', async (req, res) => {
  try {
    const userId = req.user!.id;

    const result = deleteAccountSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }

    const auth = await get_user_auth(userId);
    if (!auth) return res.status(404).json(fail('api.account.notFound'));

    const passwordOk = await bcrypt.compare(result.data.currentPassword, auth.passwordHash);
    if (!passwordOk) {
      return res.status(400).json(fail('api.account.wrongPassword'));
    }

    // Audyt PRZED usunięciem (delete_account anonimizuje user_email w audycie,
    // więc zapisujemy najpierw zdarzenie account_delete z prawdziwym e-mailem,
    // a potem delete_account podmienia wszystkie wcześniejsze user_email na anonimowy).
    // Celowo: najpierw audyt delete, potem anonimizacja — odwrotna kolejność dałaby
    // anonimowy email w samym wpisie account_delete, co utrudnia forensics.
    try {
      await writeAudit({
        userId,
        userEmail: auth.email,
        action: 'account_delete',
        entityType: 'user',
        entityId: userId,
        ip: req.ip,
        userAgent: req.get('user-agent'),
      });
    } catch (auditErr) {
      logger.error('Nie udało się zapisać audytu usunięcia konta', { err: auditErr, userId });
    }

    await delete_account(userId);

    // Usuń folder plików usera z dysku (best-effort — kaskada FK usuwa rekordy photos,
    // ale pliki na dysku muszą zniknąć osobno).
    const userUploadDir = path.join(env.uploadDir, String(userId));
    fs.rm(userUploadDir, { recursive: true, force: true }).catch((err) =>
      logger.error('Nie udało się usunąć katalogu uploadu usera', { err, userId, dir: userUploadDir }),
    );

    clearRefreshCookie(res);
    res.json(ok('api.account.deleted'));
  } catch (error) {
    logger.error('Błąd trasy DELETE /account', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

export const accountApi = router;
