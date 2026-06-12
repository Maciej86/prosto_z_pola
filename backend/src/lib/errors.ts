/**
 * Błędy z przypisanym kodem HTTP. Rzucamy je w warstwie logiki (service),
 * a centralny error handler zamienia je na spójną odpowiedź JSON.
 */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** 409 — konflikt, np. e‑mail już zajęty. */
export class ConflictError extends HttpError {
  constructor(message: string) {
    super(409, message);
  }
}

/** 400 — dane nie przeszły walidacji. `details` niesie listę problemów. */
export class ValidationError extends HttpError {
  constructor(details: unknown, message = 'Nieprawidłowe dane wejściowe') {
    super(400, message, details);
  }
}
