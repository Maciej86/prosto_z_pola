import { Router } from 'express';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { registerSchema, verifyEmailSchema, resendVerificationSchema } from '../config/schemas.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { writeAudit } from '../lib/audit.js';
import { createVerificationToken, hashToken } from '../lib/tokens.js';
import { buildVerifyEmail } from '../lib/emails/verify-email.js';
import { sendMail } from '../lib/mailer.js';
import { create_user } from '../query/create_user/create_user.js';
import { issue_verification_token } from '../query/issue_verification_token/issue_verification_token.js';
import { verify_email_token } from '../query/verify_email_token/verify_email_token.js';
import { find_unverified_user } from '../query/find_unverified_user/find_unverified_user.js';

/** Trasy modułu auth, montowane pod /api/auth (patrz server.ts). */
const router = Router();

/**
 * Wystawia token i wysyła mail weryfikacyjny. Wydzielone, bo używają tego
 * zarówno /register, jak i /resend-verification. Błąd wysyłki NIE wywraca
 * operacji wywołującej — jest tu logowany i przerzucany dalej do obsługi w trasie.
 */
const sendVerificationEmail = async (user: { id: number; email: string; displayName: string }) => {
  const { raw, hash } = createVerificationToken();
  await issue_verification_token({ userId: user.id, tokenHash: hash, ttlHours: env.emailVerifyTtlHours });
  const verifyUrl = `${env.app.url}/verify?token=${raw}`;
  const mail = buildVerifyEmail({ displayName: user.displayName, verifyUrl });
  await sendMail({ to: user.email, subject: mail.subject, text: mail.text, html: mail.html });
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
      // `i.message` to klucz tłumaczenia (definiowany w schemacie).
      const fields = result.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      }));
      return res.status(400).json(fail('api.validation.failed', { fields }));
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
      const fields = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return res.status(400).json(fail('api.validation.failed', { fields }));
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
router.post('/resend-verification', async (req, res) => {
  try {
    const result = resendVerificationSchema.safeParse(req.body);
    if (!result.success) {
      const fields = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return res.status(400).json(fail('api.validation.failed', { fields }));
    }

    const user = await find_unverified_user(result.data.email);
    if (user) {
      try {
        await sendVerificationEmail(user);
        await writeAudit({
          userId: user.id,
          userEmail: user.email,
          action: 'email_verify_resent',
          entityType: 'user',
          entityId: user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
        });
      } catch (mailErr) {
        logger.error('Nie udało się ponownie wysłać maila weryfikacyjnego', { err: mailErr, userId: user.id });
      }
    }

    // Zawsze ten sam komunikat — nie zdradzamy, czy e-mail jest w bazie.
    res.send(ok('api.auth.resendSuccess'));
  } catch (error) {
    logger.error('Błąd trasy /resend-verification', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

export const authApi = router;
