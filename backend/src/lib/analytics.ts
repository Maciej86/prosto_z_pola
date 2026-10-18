import { createHash } from 'node:crypto';

// Czyste funkcje pomocnicze analityki (bez bazy) — łatwe do testów jednostkowych.
// Zasada: do bazy nie trafia nic, co pozwala wskazać człowieka (IP, pełny user-agent,
// konto). Szczegóły i uzasadnienie: komentarz przy tabeli analytics_events w db/schema.sql.

export type Device = 'mobile' | 'tablet' | 'desktop';

/** Boty, crawlery, podglądy linków i narzędzia testowe — ich wejść nie liczymy. */
const BOT_RE =
  /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegram|discord|preview|headless|lighthouse|pagespeed|curl|wget|python-requests|axios|node-fetch/i;

export const isBot = (userAgent: string): boolean => userAgent.trim() === '' || BOT_RE.test(userAgent);

/** Klasa urządzenia z user-agenta (sam UA nie jest zapisywany). */
export const deviceFromUserAgent = (userAgent: string): Device => {
  if (/ipad|tablet|kindle|silk|playbook|(android(?!.*mobile))/i.test(userAgent)) return 'tablet';
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(userAgent)) return 'mobile';
  return 'desktop';
};

/**
 * Z pełnego `document.referrer` zostawia sam host (bez ścieżki i parametrów, które mogą
 * zawierać dane). Wejścia z własnej domeny (`ownHosts`) i niepoprawne adresy → null.
 */
export const referrerHost = (referrer: string | undefined, ownHosts: readonly string[]): string | null => {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '').slice(0, 120);
    return ownHosts.includes(host) ? null : host;
  } catch {
    return null;
  }
};

/** Hosty własnej aplikacji (z APP_URL i CORS_ORIGINS) — odsyłacze z nich pomijamy. */
export const ownHostsFrom = (urls: readonly string[]): string[] =>
  urls.flatMap((u) => {
    try {
      return [new URL(u).hostname.toLowerCase().replace(/^www\./, '')];
    } catch {
      return [];
    }
  });

/**
 * Anonimowy, JEDNODNIOWY identyfikator odwiedzającego: sha256(sól dnia | IP | UA), 16 znaków hex.
 * Sól zmienia się codziennie, a poprzednia jest kasowana, więc jutro ta sama osoba dostanie
 * inny skrót — nie da się jej śledzić między dniami ani odtworzyć IP (wzorzec Plausible).
 */
export const visitorHash = (salt: string, ip: string, userAgent: string): string =>
  createHash('sha256').update(`${salt}|${ip}|${userAgent}`).digest('hex').slice(0, 16);

/** Czy przeglądarka prosi o brak śledzenia (Do Not Track lub Global Privacy Control). */
export const prefersNoTracking = (headers: { dnt?: string; secGpc?: string }): boolean =>
  headers.dnt === '1' || headers.secGpc === '1';

/**
 * Prosty limiter „N zdarzeń na minutę na klucz” w pamięci procesu. Chroni bazę przed
 * zalaniem śmieciowymi zdarzeniami. Przy wielu instancjach serwera każda liczy osobno —
 * na naszą skalę wystarczy.
 */
export const createRateLimiter = (limit: number, windowMs = 60_000) => {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (key: string, now = Date.now()): boolean => {
    // Sprzątanie, żeby mapa nie rosła bez końca.
    if (hits.size > 10_000) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    }
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= limit;
  };
};
