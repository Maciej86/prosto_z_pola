import type { RequestHandler } from 'express';
import { ok } from '../../lib/response.js';
import { registerUser } from './auth.service.js';

/**
 * POST /api/auth/register — body jest już zwalidowane przez middleware ZOD.
 * Sukces → 201 i koperta { error:false, message:'api.auth.registerSuccess', data:{ user } }.
 * Błędy lecą do error handlera.
 */
export const register: RequestHandler = async (req, res, next) => {
  try {
    const user = await registerUser(req.body, {
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json(ok('api.auth.registerSuccess', { user }));
  } catch (e) {
    next(e);
  }
};
