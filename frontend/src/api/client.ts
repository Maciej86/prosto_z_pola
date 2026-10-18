import { getAccessToken, setAccessToken, notifySessionExpired } from './tokenStore';

// Cienki klient HTTP do backendu. Bazowy URL z .env (VITE_API_URL),
// z fallbackiem na lokalny serwer Express.
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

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

// `new Headers(extra)` poprawnie obsługuje wszystkie formy HeadersInit
// (obiekt, tablica par, instancja Headers) — spread gubiłby dwie ostatnie.
const buildHeaders = (extra?: HeadersInit): Headers => {
  const headers = new Headers(extra);
  const token = getAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return headers;
};

// Jednorazowy refresh współdzielony między równoległymi żądaniami (single-flight).
let refreshing: Promise<boolean> | null = null;
const tryRefresh = (): Promise<boolean> => {
  if (!refreshing) {
    refreshing = fetch(`${API_URL}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
      .then(async (r) => {
        const env = (await r.json().catch(() => null)) as ApiEnvelope<{ accessToken: string }> | null;
        if (!r.ok || !env || env.error || !env.data) return false;
        setAccessToken(env.data.accessToken);
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
};

const request = async <T>(path: string, init?: RequestInit, retry = true): Promise<ApiEnvelope<T>> => {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      credentials: 'include',
      ...init,
      headers: buildHeaders(init?.headers),
    });
  } catch {
    throw new ApiError(0, 'api.network');
  }

  // Access token wygasł → spróbuj raz odświeżyć i ponów oryginalne żądanie.
  // WYJĄTEK: endpointy /api/auth/* — ich 401 jest ZNACZĄCY (złe dane logowania),
  // a nie oznacza wygasłego access tokenu. Bez tego wyjątku 401 z /api/auth/login
  // odpalał refresh; gdy sesja wygasła, refresh zawodził i zamiast „złe dane"
  // pokazywaliśmy „sesja wygasła". (Sam refresh i tak leci osobno przez tryRefresh.)
  const isAuthEndpoint = path.startsWith('/api/auth/');
  if (res.status === 401 && retry && !isAuthEndpoint) {
    const refreshed = await tryRefresh();
    if (refreshed) return request<T>(path, init, false);
    notifySessionExpired();
    throw new ApiError(401, 'api.auth.sessionExpired');
  }

  const envelope = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!res.ok || !envelope || envelope.error) {
    const fields = (envelope?.data as { fields?: ApiFieldError[] } | null)?.fields;
    throw new ApiError(res.status, envelope?.message ?? 'api.server.error', fields);
  }
  return envelope;
};

/** GET — zwraca samo `data`. */
export const apiGet = async <T>(path: string): Promise<T> => (await request<T>(path)).data as T;

/** Buduje query-string `?cursor=&limit=` (pomija puste). */
export const pageQuery = (cursor?: string, limit?: number): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (limit) p.set('limit', String(limit));
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** POST — zwraca całą kopertę. */
export const apiPost = <T>(path: string, body: unknown): Promise<ApiEnvelope<T>> =>
  request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

/** POST multipart/form-data (upload plików) — zwraca całą kopertę. */
export const apiUpload = <T>(path: string, body: FormData): Promise<ApiEnvelope<T>> =>
  request<T>(path, { method: 'POST', body });

/** PATCH/DELETE itp. — zwraca całą kopertę. Body opcjonalne. */
export const apiSend = <T>(method: 'PATCH' | 'DELETE' | 'PUT', path: string, body?: unknown): Promise<ApiEnvelope<T>> =>
  request<T>(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
