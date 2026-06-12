/**
 * Jednolity format KAŻDEJ odpowiedzi API:
 *   { error, message, data }
 * - `error`   — czy odpowiedź to błąd (true/false),
 * - `message` — KLUCZ TŁUMACZENIA (np. "api.auth.emailTaken"); tłumaczony na froncie,
 *   nigdy gotowy polski tekst,
 * - `data`    — ładunek (obiekt/tablica) albo null.
 */
export interface ApiEnvelope<T> {
  error: boolean;
  message: string;
  data: T | null;
}

/** Odpowiedź poprawna. */
export const ok = <T>(message: string, data: T | null = null): ApiEnvelope<T> => ({
  error: false,
  message,
  data,
});

/** Odpowiedź błędna. */
export const fail = <T = null>(message: string, data: T | null = null): ApiEnvelope<T> => ({
  error: true,
  message,
  data,
});
