import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

// Bezpieczne pobieranie cudzych stron przez Radar wydarzeń:
//  • tylko http(s) i tylko adresy publiczne — blokada SSRF (serwer nie może posłużyć do
//    zaglądania do naszej sieci wewnętrznej, np. http://localhost:3306 czy 192.168.x.x),
//  • ręczne przekierowania (każde sprawdzane osobno), limit czasu i rozmiaru,
//  • szacunek dla robots.txt i przedstawiający się User-Agent.

export const RADAR_USER_AGENT = 'RadarWydarzen/1.0 (lokalny katalog ofert rolniczych; raz dziennie)';
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;

export class RadarFetchError extends Error {
  constructor(
    readonly kind: 'blocked' | 'error',
    message: string,
  ) {
    super(message);
    this.name = 'RadarFetchError';
  }
}

/** Czy adres IP jest prywatny / lokalny / zarezerwowany (IPv4 i IPv6). */
export const isPrivateIp = (ip: string): boolean => {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6 === '::' || v6 === '::1') return true;
  if (v6.startsWith('::ffff:')) return isPrivateIp(v6.slice(7));
  return /^(fc|fd|fe8|fe9|fea|feb)/.test(v6);
};

/** Rzuca, gdy adres nie jest publicznym http(s). */
export const assertPublicUrl = async (raw: string): Promise<URL> => {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new RadarFetchError('error', 'Niepoprawny adres');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new RadarFetchError('error', 'Dozwolone tylko http(s)');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (addresses.length === 0) throw new RadarFetchError('error', 'Nie można znaleźć serwera');
  if (addresses.some(isPrivateIp)) throw new RadarFetchError('error', 'Adres wewnętrzny jest niedozwolony');
  return url;
};

/**
 * Sprawdza robots.txt (grupa „*”): ścieżka zablokowana, jeśli pasuje do Disallow, a nie pasuje
 * do dłuższego Allow. Brak pliku = wolno. Uproszczenie: bez obsługi znaków * i $ w regułach.
 */
export const robotsAllows = (robotsTxt: string, path: string): boolean => {
  const lines = robotsTxt.split(/\r?\n/).map((l) => l.replace(/#.*$/, '').trim());
  let inStar = false;
  let sawRuleInGroup = false;
  const allow: string[] = [];
  const disallow: string[] = [];
  for (const line of lines) {
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === 'user-agent') {
      if (sawRuleInGroup) { inStar = false; sawRuleInGroup = false; }
      if (value === '*') inStar = true;
    } else if (key === 'allow' || key === 'disallow') {
      sawRuleInGroup = true;
      if (!inStar || value === '') continue;
      (key === 'allow' ? allow : disallow).push(value.replace(/[*$].*$/, ''));
    }
  }
  const longest = (rules: string[]) => Math.max(-1, ...rules.filter((r) => path.startsWith(r)).map((r) => r.length));
  const d = longest(disallow);
  return d === -1 || longest(allow) >= d;
};

const readCapped = async (res: Response): Promise<string> => {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return new TextDecoder('utf-8').decode(Buffer.concat(chunks));
};

const fetchOnce = async (url: URL): Promise<Response> =>
  fetch(url, {
    redirect: 'manual',
    headers: { 'User-Agent': RADAR_USER_AGENT, Accept: 'text/html,application/xhtml+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.5' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

/** Pobiera stronę po sprawdzeniu adresu i robots.txt. Zwraca tekst (max 2 MB) i adres końcowy. */
export const fetchPublicText = async (raw: string): Promise<{ text: string; finalUrl: string }> => {
  let url = await assertPublicUrl(raw);

  const robotsRes = await fetchOnce(new URL('/robots.txt', url)).catch(() => null);
  if (robotsRes?.ok && !robotsAllows(await readCapped(robotsRes), url.pathname)) {
    throw new RadarFetchError('blocked', 'robots.txt nie pozwala na pobieranie tej strony');
  }

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res: Response;
    try {
      res = await fetchOnce(url);
    } catch {
      throw new RadarFetchError('error', 'Brak odpowiedzi serwera');
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      url = await assertPublicUrl(new URL(res.headers.get('location')!, url).toString());
      continue;
    }
    if (!res.ok) throw new RadarFetchError('error', `HTTP ${res.status}`);
    return { text: await readCapped(res), finalUrl: url.toString() };
  }
  throw new RadarFetchError('error', 'Za dużo przekierowań');
};
