import { Router } from 'express';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../config/schemas.js';
import type { ZodType } from 'zod';
import { ok, fail } from '../lib/response.js';
import { validationFields } from '../lib/validation.js';
import { logger } from '../lib/logger.js';
import { writeAudit, type AuditAction } from '../lib/audit.js';
import { createToken, hashToken } from '../lib/tokens.js';
import { signAccessToken } from '../lib/jwt.js';
import { dummyPasswordHash } from '../lib/password.js';
import type { PublicUser } from '../lib/user.js';
import { issueSingleUseToken } from '../lib/single-use-token.js';
import { setRefreshCookie, clearRefreshCookie, REFRESH_COOKIE } from '../lib/auth-cookie.js';
import { buildVerifyEmail } from '../lib/emails/verify-email.js';
import { buildResetPasswordEmail } from '../lib/emails/reset-password-email.js';
import { sendMail } from '../lib/mailer.js';
import { create_user } from '../query/auth/create_user.js';
import { verify_email_token } from '../query/auth/verify_email_token.js';
import { find_unverified_user } from '../query/auth/find_unverified_user.js';
import { find_user_for_login } from '../query/auth/find_user_for_login.js';
import { find_user_by_email } from '../query/auth/find_user_by_email.js';
import { issue_refresh_token } from '../query/auth/issue_refresh_token.js';
import { reset_password_with_token } from '../query/auth/reset_password_with_token.js';
import { rotate_refresh_token } from '../query/auth/rotate_refresh_token.js';
import { revoke_refresh_token } from '../query/auth/revoke_refresh_token.js';

/** Trasy modułu auth, montowane pod /api/auth (patrz server.ts). */
const router = Router();

/**
 * Wystawia token i wysyła mail weryfikacyjny. Wydzielone, bo używają tego
 * zarówno /register, jak i /resend-verification. Błąd wysyłki NIE wywraca
 * operacji wywołującej — jest tu logowany i przerzucany dalej do obsługi w trasie.
 */
const sendVerificationEmail = async (user: { id: number; email: string; displayName: string }) => {
  const { raw, hash } = createToken();
  await issueSingleUseToken('email_verification_tokens', {
    userId: user.id,
    tokenHash: hash,
    ttlHours: env.emailVerifyTtlHours,
  });
  const verifyUrl = `${env.app.url}/verify?token=${raw}`;
  const mail = buildVerifyEmail({ displayName: user.displayName, verifyUrl });
  await sendMail({ to: user.email, subject: mail.subject, text: mail.text, html: mail.html });
};

/**
 * Wystawia token resetu hasła i wysyła mail z linkiem. Błąd wysyłki przerzucany
 * dalej do obsługi w trasie (logowany, nie wywraca odpowiedzi „zawsze sukces").
 */
const sendPasswordResetEmail = async (user: { id: number; email: string; displayName: string }) => {
  const { raw, hash } = createToken();
  await issueSingleUseToken('password_reset_tokens', {
    userId: user.id,
    tokenHash: hash,
    ttlHours: env.passwordResetTtlHours,
  });
  const resetUrl = `${env.app.url}/reset-hasla?token=${raw}`;
  const mail = buildResetPasswordEmail({ displayName: user.displayName, resetUrl });
  await sendMail({ to: user.email, subject: mail.subject, text: mail.text, html: mail.html });
};

/**
 * Domyka odpowiedź sesji (wspólne dla /login i /refresh):
 *  1. PODPISUJE access token,
 *  2. dopiero potem ustawia ciasteczko refresh (`refreshRaw`),
 *  3. odsyła kopertę { user, accessToken }.
 *
 * Kolejność celowa: ciasteczko ustawiamy WYŁĄCZNIE po udanym podpisie — gdyby
 * podpis rzucił (np. błędny JWT_ACCESS_TTL), nie zostawimy w przeglądarce
 * ciasteczka bez działającej sesji.
 */
const sendSession = (res: import('express').Response, user: PublicUser, refreshRaw: string) => {
  const accessToken = signAccessToken({ sub: user.id, role: user.role });
  setRefreshCookie(res, refreshRaw);
  res.send(ok('api.auth.loginSuccess', { user, accessToken }));
};

/** Minimalne dane konta potrzebne do wysłania linku (resend / forgot). */
interface LinkRecipient {
  id: number;
  email: string;
  displayName: string;
}

/**
 * Wspólny handler tras „wyślij jednorazowy link na e-mail" (/resend-verification,
 * /forgot-password). Wzorzec anti-enumeration: walidacja → znajdź konto → jeśli
 * istnieje, wyślij link i zapisz audyt (błąd wysyłki tylko logujemy, nie wywraca
 * odpowiedzi) → ZAWSZE odpowiedz tym samym `successKey`, niezależnie czy konto jest.
 *
 * Jedno miejsce = przyszły rate-limit / zmiana formatu trafia od razu do obu tras.
 */
const handleLinkRequest = async (
  req: import('express').Request,
  res: import('express').Response,
  opts: {
    schema: ZodType<{ email: string }>;
    findUser: (email: string) => Promise<LinkRecipient | null>;
    sendEmail: (user: LinkRecipient) => Promise<void>;
    auditAction: AuditAction;
    successKey: string;
    errorContext: string; // do logów
  },
) => {
  try {
    const result = opts.schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }

    const user = await opts.findUser(result.data.email);
    if (user) {
      try {
        await opts.sendEmail(user);
        await writeAudit({
          userId: user.id,
          userEmail: user.email,
          action: opts.auditAction,
          entityType: 'user',
          entityId: user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
        });
      } catch (mailErr) {
        logger.error(`Nie udało się wysłać linku (${opts.errorContext})`, { err: mailErr, userId: user.id });
      }
    }

    // Zawsze ten sam komunikat — nie zdradzamy, czy e-mail jest w bazie.
    res.send(ok(opts.successKey));
  } catch (error) {
    logger.error(`Błąd trasy link-request (${opts.errorContext})`, { error });
    res.status(500).json(fail('api.server.error'));
  }
};

/**
 * POST /api/auth/register — rejestracja konta (rolnik/klient).
 * Walidacja inline (ZOD) → hash bcrypt → query create_user → koperta { error, message, data }.
 * Błędne dane → 400 z listą pól; reszta wg koperty zwróconej przez query.
 */
router.post('/register', async (req, res) => {
  try {
    const result = registerSchema.safeParse(req.body);
    if (!result.success) {
      // `message` w każdym błędzie to klucz tłumaczenia (front go tłumaczy).
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }

    const input = result.data;
    const passwordHash = await bcrypt.hash(input.password, env.bcryptRounds);
    const farmName = input.role === 'farmer' ? (input.farmName ?? null) : null;

    const envelope = await create_user({
      email: input.email,
      passwordHash,
      role: input.role,
      displayName: input.displayName,
      farmName,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });

    // Konto powstało jako niezweryfikowane — wyślij link potwierdzający.
    // Błąd SMTP nie wywraca rejestracji: konto zostaje, user użyje "wyślij ponownie".
    if (!envelope.error && envelope.data) {
      const { id, email, displayName } = envelope.data.user;
      try {
        await sendVerificationEmail({ id, email, displayName });
        await writeAudit({
          userId: id,
          userEmail: email,
          action: 'email_verify_sent',
          entityType: 'user',
          entityId: id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
        });
      } catch (mailErr) {
        logger.error('Nie udało się wystawić tokenu lub wysłać maila weryfikacyjnego przy rejestracji', { err: mailErr, userId: id });
      }
    }

    res.send(envelope);
  } catch (error) {
    logger.error('Błąd trasy /register', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/**
 * POST /api/auth/verify — potwierdzenie adresu e-mail.
 * Body: { token }. Walidacja → hash → query verify_email_token → koperta.
 */
router.post('/verify', async (req, res) => {
  try {
    const result = verifyEmailSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }

    const envelope = await verify_email_token(hashToken(result.data.token));

    if (!envelope.error && envelope.data) {
      try {
        await writeAudit({
          userId: envelope.data.userId,
          userEmail: envelope.data.email,
          action: 'email_verified',
          entityType: 'user',
          entityId: envelope.data.userId,
          ip: req.ip,
          userAgent: req.get('user-agent'),
        });
      } catch (auditErr) {
        logger.error('Nie udało się zapisać audytu weryfikacji', { err: auditErr });
      }
    }

    res.send(envelope);
  } catch (error) {
    logger.error('Błąd trasy /verify', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/**
 * POST /api/auth/resend-verification — ponowna wysyłka linku.
 * Body: { email }. Odpowiedź ZAWSZE identyczna (ochrona przed user enumeration):
 * faktycznie wysyłamy mail tylko gdy konto istnieje i jest niezweryfikowane.
 */
router.post('/resend-verification', (req, res) =>
  handleLinkRequest(req, res, {
    schema: resendVerificationSchema,
    findUser: find_unverified_user,
    sendEmail: sendVerificationEmail,
    auditAction: 'email_verify_resent',
    successKey: 'api.auth.resendSuccess',
    errorContext: 'resend-verification',
  }),
);

/**
 * POST /api/auth/login — logowanie e-mailem + hasłem.
 * Kolejność celowa (bezpieczeństwo):
 *  1. zły e-mail LUB złe hasło → ten sam błąd `invalidCredentials` (nie zdradzamy, co nie pasuje),
 *  2. hasło OK, ale konto niezweryfikowane → `emailNotVerified` (ujawniane tylko temu, kto zna hasło),
 *  3. sukces → access (JWT w kopercie) + refresh (ciasteczko httpOnly).
 */
router.post('/login', async (req, res) => {
  try {
    const result = loginSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }

    const user = await find_user_for_login(result.data.email);
    // Porównujemy hasło ZAWSZE — także gdy konta nie ma (stały, fałszywy hash
    // liczony z env.bcryptRounds), żeby czas odpowiedzi nie zdradzał istnienia e-maila.
    const passwordOk = await bcrypt.compare(result.data.password, user?.passwordHash ?? dummyPasswordHash);

    if (!user || !passwordOk) {
      return res.status(401).json(fail('api.auth.invalidCredentials'));
    }
    if (user.emailVerifiedAt === null) {
      return res.status(403).json(fail('api.auth.emailNotVerified'));
    }
    if (user.blockedAt !== null) {
      return res.status(403).json(fail('api.auth.accountBlocked'));
    }

    const sessionUser: PublicUser = {
      id: user.id,
      email: user.email,
      role: user.role,
      displayName: user.displayName,
      farmName: user.farmName,
      avatarUrl: user.avatarUrl ?? null,
    };

    // Nowy refresh token (hash do bazy, surowy do ciasteczka).
    const { raw, hash } = createToken();
    await issue_refresh_token({
      userId: user.id,
      tokenHash: hash,
      ttlDays: env.auth.refreshTtlDays,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });

    try {
      await writeAudit({
        userId: user.id,
        userEmail: user.email,
        action: 'login',
        entityType: 'user',
        entityId: user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
      });
    } catch (auditErr) {
      logger.error('Nie udało się zapisać audytu logowania', { err: auditErr, userId: user.id });
    }

    sendSession(res, sessionUser, raw);
  } catch (error) {
    logger.error('Błąd trasy /login', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/**
 * POST /api/auth/refresh — wymiana refresh tokenu (z ciasteczka) na nowy access.
 * ROTACJA: stary refresh jest unieważniany, wydajemy nowy (nowe ciasteczko).
 * Służy też do bootstrapu sesji po odświeżeniu strony (front nie ma już access w pamięci).
 *
 * Rozróżniamy dwa rodzaje niepowodzenia:
 *  - token nieważny (rotate zwraca null) → 401 + czyścimy ciasteczko (front ma się wylogować),
 *  - błąd infrastruktury (rotate RZUCA, np. chwilowa awaria bazy) → 500 i NIE czyścimy
 *    ciasteczka — poprawna sesja nie powinna padać przez przejściowy problem z bazą.
 */
router.post('/refresh', async (req, res) => {
  try {
    const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!raw) {
      return res.status(401).json(fail('api.auth.sessionExpired'));
    }

    const { raw: newRaw, hash: newHash } = createToken();
    let user;
    try {
      user = await rotate_refresh_token({
        oldHash: hashToken(raw),
        newHash,
        ttlDays: env.auth.refreshTtlDays,
        ip: req.ip,
        userAgent: req.get('user-agent'),
      });
    } catch (dbErr) {
      // Błąd bazy/deadlock — nie ruszaj ciasteczka, oddaj 500 (front może ponowić).
      logger.error('Błąd rotacji refresh tokenu', { err: dbErr });
      return res.status(500).json(fail('api.server.error'));
    }

    if (!user) {
      clearRefreshCookie(res);
      return res.status(401).json(fail('api.auth.sessionExpired'));
    }

    sendSession(res, user, newRaw);
  } catch (error) {
    logger.error('Błąd trasy /refresh', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/**
 * POST /api/auth/logout — unieważnia refresh token i czyści ciasteczko.
 * Idempotentny: brak ciasteczka / nieznany token też kończy się sukcesem.
 */
router.post('/logout', async (req, res) => {
  try {
    const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (raw) {
      try {
        const owner = await revoke_refresh_token(hashToken(raw));
        if (owner) {
          await writeAudit({
            userId: owner.userId,
            userEmail: owner.email,
            action: 'logout',
            entityType: 'user',
            entityId: owner.userId,
            ip: req.ip,
            userAgent: req.get('user-agent'),
          });
        }
      } catch (revokeErr) {
        logger.error('Nie udało się unieważnić refresh tokenu przy wylogowaniu', { err: revokeErr });
      }
    }
    clearRefreshCookie(res);
    res.send(ok('api.auth.logoutSuccess'));
  } catch (error) {
    logger.error('Błąd trasy /logout', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/**
 * POST /api/auth/forgot-password — prośba o link do zmiany hasła.
 * Body: { email }. Odpowiedź ZAWSZE identyczna (ochrona przed user enumeration):
 * mail wysyłamy tylko gdy konto istnieje.
 */
router.post('/forgot-password', (req, res) =>
  handleLinkRequest(req, res, {
    schema: forgotPasswordSchema,
    findUser: find_user_by_email,
    sendEmail: sendPasswordResetEmail,
    auditAction: 'password_reset_requested',
    successKey: 'api.auth.forgotPasswordSuccess',
    errorContext: 'forgot-password',
  }),
);

/**
 * POST /api/auth/reset-password — ustawia nowe hasło na podstawie tokenu z linku.
 * Body: { token, password }. Walidacja → hash bcrypt → query (transakcja) → koperta.
 * Po sukcesie wszystkie sesje usera są unieważnione (patrz reset_password_with_token).
 */
router.post('/reset-password', async (req, res) => {
  try {
    const result = resetPasswordSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }

    const passwordHash = await bcrypt.hash(result.data.password, env.bcryptRounds);
    const envelope = await reset_password_with_token(hashToken(result.data.token), passwordHash);

    if (!envelope.error && envelope.data) {
      const { userId, email, emailJustVerified } = envelope.data;
      try {
        await writeAudit({
          userId,
          userEmail: email,
          action: 'password_reset',
          entityType: 'user',
          entityId: userId,
          ip: req.ip,
          userAgent: req.get('user-agent'),
        });
        // Reset niezweryfikowanego konta potwierdza też adres — odnotuj to osobno.
        if (emailJustVerified) {
          await writeAudit({
            userId,
            userEmail: email,
            action: 'email_verified',
            entityType: 'user',
            entityId: userId,
            ip: req.ip,
            userAgent: req.get('user-agent'),
          });
        }
      } catch (auditErr) {
        logger.error('Nie udało się zapisać audytu resetu hasła', { err: auditErr });
      }
    }

    res.send(envelope);
  } catch (error) {
    logger.error('Błąd trasy /reset-password', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

export const authApi = router;
