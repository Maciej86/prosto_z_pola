/**
 * Błędy z kodem HTTP. `message` to KLUCZ TŁUMACZENIA (np. "api.auth.emailTaken"),
 * nie gotowy tekst — centralny error handler pakuje je w kopertę { error, message, data }.
 */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    messageKey: string,
    public readonly data?: unknown,
  ) {
    super(messageKey);
    this.name = new.target.name;
  }
}

/** 409 — konflikt, np. e‑mail już zajęty. */
export class ConflictError extends HttpError {
  constructor(messageKey: string) {
    super(409, messageKey);
  }
}

/** Pojedynczy błąd pola z walidacji — `message` jest kluczem tłumaczenia. */
export interface FieldError {
  path: string;
  message: string;
}

/** 400 — walidacja nie przeszła. Lista pól ląduje w `data.fields`. */
export class ValidationError extends HttpError {
  constructor(fields: FieldError[]) {
    super(400, 'api.validation.failed', { fields });
  }
}
