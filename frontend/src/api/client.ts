// Cienki klient HTTP do backendu. Bazowy URL z .env (VITE_API_URL),
// z fallbackiem na lokalny serwer Express.
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

/** Jednolita koperta odpowiedzi z backendu. `message` to klucz tłumaczenia. */
export interface ApiEnvelope<T> {
  message: string;
  error: boolean;
  data: T | null;
}

/** Błąd pola z walidacji backendu — `message` to klucz tłumaczenia. */
export interface ApiFieldError {
  path: string;
  message: string;
}

/**
 * Błąd odpowiedzi API. `message` (z Error) to KLUCZ TŁUMACZENIA do pokazania
 * użytkownikowi; `fields` (jeśli jest) to błędy walidacji per pole.
 * `status === 0` oznacza brak połączenia.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly fields?: ApiFieldError[];

  constructor(status: number, messageKey: string, fields?: ApiFieldError[]) {
    super(messageKey);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

const request = async <T>(path: string, init?: RequestInit): Promise<ApiEnvelope<T>> => {
  let res: Response;
  try {
    // `credentials: 'include'` → przeglądarka wysyła/odbiera ciasteczko refresh
    // (httpOnly). Bez tego sesja nie działa między żądaniami.
    res = await fetch(`${API_URL}${path}`, { credentials: 'include', ...init });
  } catch {
    throw new ApiError(0, 'api.network');
  }

  const envelope = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!res.ok || !envelope || envelope.error) {
    const fields = (envelope?.data as { fields?: ApiFieldError[] } | null)?.fields;
    throw new ApiError(res.status, envelope?.message ?? 'api.server.error', fields);
  }
  return envelope;
};

/** GET — zwraca samo `data` z koperty. */
export const apiGet = async <T>(path: string): Promise<T> =>
  (await request<T>(path)).data as T;

/** POST — zwraca całą kopertę (caller korzysta z `message` i `data`). */
export const apiPost = <T>(path: string, body: unknown): Promise<ApiEnvelope<T>> =>
  request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
