import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { ValidationError } from '../lib/errors.js';

/**
 * Tworzy middleware walidujący `req.body` podanym schematem ZOD.
 * Sukces → podmienia body na dane oczyszczone/przetypowane i woła next().
 * Porażka → przekazuje ValidationError (z listą problemów) do error handlera.
 */
export const validateBody =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      }));
      return next(new ValidationError(details));
    }
    req.body = result.data;
    next();
  };
