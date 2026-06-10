// Cienki klient HTTP do backendu. Bazowy URL z .env (VITE_API_URL),
// z fallbackiem na lokalny serwer Express.
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export const apiGet = async <T>(path: string): Promise<T> => {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) {
    throw new Error(`Błąd API ${res.status} dla ${path}`);
  }
  return res.json() as Promise<T>;
};
