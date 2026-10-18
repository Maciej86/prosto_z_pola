import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';

// Bezpieczne pobieranie cudzych stron przez Radar wydarzeń:
//  • tylko http(s) i tylko adresy publiczne — blokada SSRF (serwer nie może posłużyć do
//    zaglądania do naszej sieci wewnętrznej, np. http://localhost:3306 czy 169.254.169.254),
//  • adres sprawdzamy W CHWILI ŁĄCZENIA (własny `lookup` dla http/https.request) — bez okna
//    na podmianę DNS między sprawdzeniem a połączeniem (DNS rebinding),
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

/**
 * Zakresy niepubliczne (RFC 6890 i pokrewne). `BlockList` z Node rozpoznaje też adresy IPv4
 * zapisane jako IPv6 (np. `::ffff:7f00:1` = 127.0.0.1), więc nie trzeba ich ręcznie rozpakowywać.
 */
const PRIVATE = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) {
  PRIVATE.addSubnet(net, prefix, 'ipv4');
}
for (const [net, prefix] of [
  ['::', 96], // ::, ::1 i przestarzałe „IPv4-compatible” (::a.b.c.d)
  ['64:ff9b::', 96], // NAT64 — prowadzi do dowolnego adresu IPv4, także prywatnego
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2001:db8::', 32],
  ['fc00::', 7],
  ['fe80::', 10],
  ['fec0::', 10],
  ['ff00::', 8],
] as const) {
  PRIVATE.addSubnet(net, prefix, 'ipv6');
}

/** Czy adres IP jest prywatny / lokalny / zarezerwowany. Nierozpoznany zapis = blokujemy. */
export const isPrivateIp = (raw: string): boolean => {
  const ip = raw.replace(/^\[|\]$/g, '');
  const family = isIP(ip);
  if (family === 0) return true;
  return PRIVATE.check(ip, family === 4 ? 'ipv4' : 'ipv6');
};

/** Rzuca, gdy adres nie jest publicznym http(s). Wstępne sprawdzenie (szybki, czytelny błąd). */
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

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

/**
 * `lookup` dla http(s).request: rozwiązuje nazwę i ODRZUCA połączenie, jeśli którykolwiek adres
 * jest niepubliczny. Ten sam wynik służy do połączenia, więc DNS nie zdąży „podmienić” adresu.
 */
export const safeLookup = (hostname: string, options: { all?: boolean; family?: number }, callback: LookupCallback): void => {
  dnsLookup(hostname, { all: true, family: options.family ?? 0 }, (err, addresses) => {
    if (err) return callback(err, []);
    if (addresses.length === 0 || addresses.some((a) => isPrivateIp(a.address))) {
      const blocked = Object.assign(new Error('Adres wewnętrzny jest niedozwolony'), { code: 'EBLOCKEDADDR' });
      return callback(blocked, []);
    }
    if (options.all) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
};

interface RawResponse {
  status: number;
  location: string | null;
  text: string;
}

/** Jedno żądanie GET bez podążania za przekierowaniami; treść ucięta do MAX_BYTES. */
const requestOnce = (url: URL): Promise<RawResponse> =>
  new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    const req = client.request(
      url,
      {
        method: 'GET',
        lookup: safeLookup as never,
        headers: {
          'User-Agent': RADAR_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.5',
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total > MAX_BYTES) {
            res.destroy();
            return;
          }
          chunks.push(chunk);
        });
        const done = () =>
          resolve({
            status: res.statusCode ?? 0,
            location: typeof res.headers.location === 'string' ? res.headers.location : null,
            text: Buffer.concat(chunks).toString('utf8'),
          });
        res.on('end', done);
        res.on('close', done); // także po ucięciu na MAX_BYTES
        res.on('error', reject);
      },
    );
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error('timeout')));
    req.on('error', (err: NodeJS.ErrnoException) =>
      reject(
        err.code === 'EBLOCKEDADDR'
          ? new RadarFetchError('error', 'Adres wewnętrzny jest niedozwolony')
          : new RadarFetchError('error', err.message === 'timeout' ? 'Przekroczony czas odpowiedzi' : 'Brak odpowiedzi serwera'),
      ),
    );
    req.end();
  });

/** GET z ręcznymi przekierowaniami — każdy kolejny adres przechodzi te same sprawdzenia. */
const fetchFollowing = async (start: URL): Promise<{ res: RawResponse; finalUrl: URL }> => {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await requestOnce(url);
    if (res.status >= 300 && res.status < 400 && res.location) {
      url = await assertPublicUrl(new URL(res.location, url).toString());
      continue;
    }
    return { res, finalUrl: url };
  }
  throw new RadarFetchError('error', 'Za dużo przekierowań');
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

/** Czy robots.txt serwisu pozwala pobrać ścieżkę (brak pliku / błąd pobrania = wolno). */
const allowedByRobots = async (url: URL): Promise<boolean> => {
  const robots = await fetchFollowing(new URL('/robots.txt', url)).catch(() => null);
  if (!robots || robots.res.status < 200 || robots.res.status >= 300) return true;
  return robotsAllows(robots.res.text, url.pathname);
};

/** Pobiera stronę po sprawdzeniu adresu i robots.txt. Zwraca tekst (max 2 MB) i adres końcowy. */
export const fetchPublicText = async (raw: string): Promise<{ text: string; finalUrl: string }> => {
  const url = await assertPublicUrl(raw);
  if (!(await allowedByRobots(url))) {
    throw new RadarFetchError('blocked', 'robots.txt nie pozwala na pobieranie tej strony');
  }
  const { res, finalUrl } = await fetchFollowing(url);
  // Po przekierowaniu na inny serwis — ponownie pytamy jego robots.txt.
  if (finalUrl.origin !== url.origin && !(await allowedByRobots(finalUrl))) {
    throw new RadarFetchError('blocked', 'robots.txt nie pozwala na pobieranie tej strony');
  }
  if (res.status < 200 || res.status >= 300) throw new RadarFetchError('error', `HTTP ${res.status}`);
  return { text: res.text, finalUrl: finalUrl.toString() };
};
