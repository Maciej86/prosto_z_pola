/**
 * Jednolity format KAŻDEJ odpowiedzi API (kolejność jak we wzorcu):
 *   { message, error, data }
 * - `message` — KLUCZ TŁUMACZENIA (np. "api.auth.emailTaken"); tłumaczony na froncie,
 *   nigdy gotowy polski tekst,
 * - `error`   — czy odpowiedź to błąd (true/false),
 * - `data`    — ładunek (obiekt/tablica) albo null.
 */
export interface ApiEnvelope<T> {
  message: string;
  error: boolean;
  data: T | null;
}

/** Odpowiedź poprawna. */
export const ok = <T>(message: string, data: T | null = null): ApiEnvelope<T> => ({
  message,
  error: false,
  data,
});

/** Odpowiedź błędna. */
export const fail = <T = null>(message: string, data: T | null = null): ApiEnvelope<T> => ({
  message,
  error: true,
  data,
});
