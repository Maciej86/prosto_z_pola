// Cienki klient HTTP do backendu. Bazowy URL z .env (VITE_API_URL),
// z fallbackiem na lokalny serwer Express.
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

/** Pojedynczy błąd walidacji z backendu (ZOD): które pole i co jest nie tak. */
export interface ApiErrorDetail {
  path: string;
  message: string;
}

/**
 * Błąd odpowiedzi API z kodem HTTP i opcjonalną listą problemów per pole.
 * `status === 0` oznacza brak połączenia (sieć/serwer nie odpowiada).
 */
export class ApiError extends Error {
  readonly status: number;
  readonly details?: ApiErrorDetail[];

  constructor(status: number, message: string, details?: ApiErrorDetail[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export const apiGet = async <T>(path: string): Promise<T> => {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) {
    throw new Error(`Błąd API ${res.status} dla ${path}`);
  }
  return res.json() as Promise<T>;
};

export const apiPost = async <T>(path: string, body: unknown): Promise<T> => {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Brak połączenia z serwerem');
  }

  const data = (await res.json().catch(() => null)) as
    | { error?: string; details?: ApiErrorDetail[] }
    | T
    | null;

  if (!res.ok) {
    const err = data as { error?: string; details?: ApiErrorDetail[] } | null;
    throw new ApiError(res.status, err?.error ?? `Błąd API ${res.status}`, err?.details);
  }
  return data as T;
};
