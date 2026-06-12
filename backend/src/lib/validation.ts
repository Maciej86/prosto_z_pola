import type { ZodError } from 'zod';

/** Pojedynczy błąd pola dla koperty walidacji (`message` to KLUCZ i18n). */
export interface FieldError {
  path: string;
  message: string;
}

/**
 * Mapuje błąd ZOD na listę `{ path, message }` do koperty `api.validation.failed`.
 * Wydzielone, bo każda trasa robiła to samo (register/verify/resend/login) —
 * jedno miejsce gwarantuje spójny format błędów walidacji między endpointami.
 */
export const validationFields = (error: ZodError): FieldError[] =>
  error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
