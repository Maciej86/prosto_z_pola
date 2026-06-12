import { Router } from 'express';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { registerSchema } from '../config/schemas.js';
import { fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { create_user } from '../query/create_user/create_user.js';

/** Trasy modułu auth, montowane pod /api/auth (patrz server.ts). */
const router = Router();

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

    res.send(envelope);
  } catch (error) {
    logger.error('Błąd trasy /register', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

export const authApi = router;
