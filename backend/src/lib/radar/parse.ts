// Parsowanie bez zależności: kanały RSS/Atom i zamiana HTML na tekst dla modelu AI.
// Celowo proste (wyrażenia regularne) — wystarcza do kalendarzy imprez i kanałów portali.

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export const decodeEntities = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });

const stripCdata = (s: string): string => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
const stripTags = (s: string): string => s.replace(/<[^>]+>/g, ' ');
// Dwa przebiegi: opisy w RSS bywają zakodowanym HTML-em (&lt;p&gt;…), który po dekodowaniu
// trzeba jeszcze raz oczyścić ze znaczników.
const clean = (s: string): string =>
  decodeEntities(stripTags(decodeEntities(stripTags(stripCdata(s))))).replace(/\s+/g, ' ').trim();

const tag = (block: string, name: string): string | null => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : null;
};

export interface FeedItem {
  title: string;
  url: string | null;
  date: string | null;
  summary: string | null;
}

/** Elementy kanału RSS 2.0 (<item>) albo Atom (<entry>). Max 50. */
export const parseFeed = (xml: string): FeedItem[] => {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  return blocks.slice(0, 50).flatMap((b) => {
    const title = clean(tag(b, 'title') ?? '');
    if (!title) return [];
    const linkText = tag(b, 'link');
    const linkHref = b.match(/<link[^>]*href=["']([^"']+)["']/i)?.[1] ?? null;
    const url = (linkText ? clean(linkText) : null) || linkHref;
    const date = clean(tag(b, 'pubDate') ?? tag(b, 'updated') ?? tag(b, 'published') ?? tag(b, 'dc:date') ?? '') || null;
    const summary = clean(tag(b, 'description') ?? tag(b, 'summary') ?? tag(b, 'content') ?? '').slice(0, 400) || null;
    return [{ title: title.slice(0, 255), url: url ? decodeEntities(url) : null, date, summary }];
  });
};

/**
 * HTML → zwięzły tekst dla modelu: bez skryptów i stylów, z zachowanymi akapitami i linkami
 * w postaci „tekst (https://…)”, żeby model mógł podać adres konkretnego wydarzenia.
 */
export const htmlToText = (html: string, baseUrl: string, maxChars = 15_000): string => {
  let s = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|iframe|template|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(nav|footer)[\s\S]*?<\/\1>/gi, ' ');
  s = s.replace(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, text: string) => {
    const label = clean(text);
    if (!label) return ' ';
    try {
      return ` ${label} (${new URL(decodeEntities(href), baseUrl).toString()}) `;
    } catch {
      return ` ${label} `;
    }
  });
  s = s.replace(/<(br|\/p|\/li|\/h[1-6]|\/div|\/tr|\/article|\/section)[^>]*>/gi, '\n');
  s = decodeEntities(stripTags(s));
  return s
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 1)
    .join('\n')
    .slice(0, maxChars);
};

/** Tekst z elementów kanału — wejście dla modelu, który wybierze same wydarzenia. */
export const feedToText = (items: FeedItem[]): string =>
  items
    .slice(0, 40)
    .map((i) => `- ${i.title}${i.date ? ` | ${i.date}` : ''}${i.url ? ` | ${i.url}` : ''}${i.summary ? `\n  ${i.summary.slice(0, 300)}` : ''}`)
    .join('\n');
