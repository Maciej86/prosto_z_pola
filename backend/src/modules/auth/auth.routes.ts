import { Router } from 'express';
import { validateBody } from '../../middleware/validate.js';
import { registerSchema } from './auth.schema.js';
import { register } from './auth.controller.js';

/** Trasy modułu auth, montowane pod /api/auth. */
export const authRoutes = Router();

authRoutes.post('/register', validateBody(registerSchema), register);
