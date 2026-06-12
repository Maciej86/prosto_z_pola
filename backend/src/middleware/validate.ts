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
      // `i.message` to klucz tłumaczenia (definiowany w schemacie ZOD).
      const fields = result.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      }));
      return next(new ValidationError(fields));
    }
    req.body = result.data;
    next();
  };
