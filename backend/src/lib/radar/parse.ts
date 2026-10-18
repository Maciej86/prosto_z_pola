// Parsowanie bez zależności: kanały RSS/Atom i zamiana HTML na tekst dla modelu AI.
// Bloki (<item>, <script>…) wycinamy LINIOWO przez indexOf — wyrażenia typu `<x>[\s\S]*?</x>`
// przy niezamkniętych tagach skanują do końca tekstu dla każdego wystąpienia (czas kwadratowy:
// 1 MB uszkodzonego HTML blokował serwer na dziesiątki sekund). Regexy zostają tylko na
// krótkich, ograniczonych fragmentach.

const MAX_INPUT = 1024 * 1024; // więcej i tak nie zmieści się w zapytaniu do modelu
const MAX_ITEM = 50_000; // pojedynczy <item>/<entry> dłuższy niż to = śmieci, pomijamy

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export const decodeEntities = (s: string): string =>
  s.replace(/&(#x[0-9a-f]{1,8}|#\d{1,9}|[a-z]{2,8});/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      // Poza zakresem Unicode albo surogat → zostawiamy jak było (String.fromCodePoint by rzucił).
      const valid = Number.isInteger(n) && n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff);
      return valid ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });

const stripCdata = (s: string): string => s.replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '');
const stripTags = (s: string): string => s.replace(/<[^>]{0,2000}>/g, ' ');
// Dwa przebiegi: opisy w RSS bywają zakodowanym HTML-em (&lt;p&gt;…), który po dekodowaniu
// trzeba jeszcze raz oczyścić ze znaczników.
const clean = (s: string): string =>
  decodeEntities(stripTags(decodeEntities(stripTags(stripCdata(s))))).replace(/\s+/g, ' ').trim();

/** Zawartość pierwszego <name>…</name> w (krótkim) bloku — liniowo, bez regexu po całości. */
const tag = (block: string, tagName: string): string | null => {
  const lower = block.toLowerCase();
  const name = tagName.toLowerCase();
  let from = 0;
  for (;;) {
    const open = lower.indexOf(`<${name}`, from);
    if (open === -1) return null;
    const after = lower[open + name.length + 1];
    // „<link” nie może złapać „<linkedin…”: po nazwie musi być spacja, „>” albo „/”.
    if (after !== '>' && after !== ' ' && after !== '\t' && after !== '\n' && after !== '/') {
      from = open + 1;
      continue;
    }
    const gt = lower.indexOf('>', open);
    if (gt === -1) return null;
    if (lower[gt - 1] === '/') return ''; // <link href="…"/>
    const close = lower.indexOf(`</${name}>`, gt);
    return close === -1 ? null : block.slice(gt + 1, close);
  }
};

/** Wycina kolejne bloki <name …>…</name> (liniowo). Niezamknięty blok kończy wycinanie. */
const blocks = (text: string, names: string[]): string[] => {
  const lower = text.toLowerCase();
  const out: string[] = [];
  let pos = 0;
  while (out.length < 50) {
    let best = -1;
    let bestName = '';
    for (const n of names) {
      const i = lower.indexOf(`<${n}`, pos);
      if (i !== -1 && (best === -1 || i < best)) {
        const ch = lower[i + n.length + 1];
        if (ch === '>' || ch === ' ' || ch === '\t' || ch === '\n') {
          best = i;
          bestName = n;
        }
      }
    }
    if (best === -1) break;
    const end = lower.indexOf(`</${bestName}>`, best);
    if (end === -1) break;
    const block = text.slice(best, end + bestName.length + 3);
    if (block.length <= MAX_ITEM) out.push(block);
    pos = end + bestName.length + 3;
  }
  return out;
};

export interface FeedItem {
  title: string;
  url: string | null;
  date: string | null;
  summary: string | null;
}

/** Elementy kanału RSS 2.0 (<item>) albo Atom (<entry>). Max 50. */
export const parseFeed = (xml: string): FeedItem[] =>
  blocks(xml.slice(0, MAX_INPUT), ['item', 'entry']).flatMap((b) => {
    const title = clean(tag(b, 'title') ?? '');
    if (!title) return [];
    const linkText = tag(b, 'link');
    const linkHref = b.match(/<link[^>]{0,500}?href=["']([^"']{1,2000})["']/i)?.[1] ?? null;
    const url = (linkText ? clean(linkText) : null) || linkHref;
    const date = clean(tag(b, 'pubDate') ?? tag(b, 'updated') ?? tag(b, 'published') ?? tag(b, 'dc:date') ?? '') || null;
    const summary = clean(tag(b, 'description') ?? tag(b, 'summary') ?? tag(b, 'content') ?? '').slice(0, 400) || null;
    return [{ title: title.slice(0, 255), url: url ? decodeEntities(url) : null, date, summary }];
  });

/** Usuwa z HTML wszystkie bloki <name>…</name> (liniowo); niezamknięty blok = ucięcie do końca. */
const removeBlocks = (html: string, names: string[]): string => {
  let out = html;
  for (const name of names) {
    const lower = out.toLowerCase();
    let result = '';
    let pos = 0;
    for (;;) {
      const open = lower.indexOf(`<${name}`, pos);
      if (open === -1) {
        result += out.slice(pos);
        break;
      }
      const ch = lower[open + name.length + 1];
      if (ch !== '>' && ch !== ' ' && ch !== '\t' && ch !== '\n' && ch !== '/') {
        result += out.slice(pos, open + 1);
        pos = open + 1;
        continue;
      }
      result += `${out.slice(pos, open)} `;
      const close = lower.indexOf(`</${name}`, open);
      if (close === -1) break;
      const gt = lower.indexOf('>', close);
      pos = gt === -1 ? out.length : gt + 1;
    }
    out = result;
  }
  return out;
};

/** Usuwa komentarze HTML liniowo. */
const removeComments = (html: string): string => {
  let result = '';
  let pos = 0;
  for (;;) {
    const open = html.indexOf('<!--', pos);
    if (open === -1) return result + html.slice(pos);
    result += `${html.slice(pos, open)} `;
    const close = html.indexOf('-->', open + 4);
    if (close === -1) return result;
    pos = close + 3;
  }
};

/**
 * HTML → zwięzły tekst dla modelu: bez skryptów i stylów, z zachowanymi akapitami i linkami
 * w postaci „tekst (https://…)”, żeby model mógł podać adres konkretnego wydarzenia.
 */
export const htmlToText = (html: string, baseUrl: string, maxChars = 15_000): string => {
  let s = removeComments(html.slice(0, MAX_INPUT));
  s = removeBlocks(s, ['script', 'style', 'noscript', 'svg', 'iframe', 'template', 'head', 'nav', 'footer']);
  // Ograniczone kwantyfikatory: nawet przy niezamkniętym <a> każde dopasowanie skanuje najwyżej ~2,5 tys. znaków.
  s = s.replace(/<a\s[^>]{0,500}?href=["']([^"'#]{1,2000})["'][^>]{0,500}>([\s\S]{0,2000}?)<\/a>/gi, (_m, href: string, text: string) => {
    const label = clean(text);
    if (!label) return ' ';
    try {
      return ` ${label} (${new URL(decodeEntities(href), baseUrl).toString()}) `;
    } catch {
      return ` ${label} `;
    }
  });
  s = s.replace(/<(?:br|\/p|\/li|\/h[1-6]|\/div|\/tr|\/article|\/section)[^>]{0,200}>/gi, '\n');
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
