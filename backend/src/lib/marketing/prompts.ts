import type { ChatMessage } from '../ai/chat.js';
import type { MarketingChannel } from '../../config/schemas.js';
import { CHANNEL_SPECS, brandHashtag } from './channels.js';

// Prompty dla modeli AI. Zasady marki = te same, co w docs/marketing (głos, zakazane słowa).
// Prompty są po polsku, bo modele lepiej trzymają język wyjściowy, gdy instrukcja jest w nim.

export const brandSystemPrompt = (brand: string): string =>
  [
    `Jesteś copywriterem marki ${brand}: to mapa świeżych ofert od rolników, lokalnych wytwórców (miody, sery, przetwory) i sąsiadów z ogródkiem.`,
    'Kupujący sprawdza, co dziś jest dostępne w okolicy, rezerwuje i odbiera osobiście (gotowe do odbioru albo samozbiór). Płaci na miejscu u sprzedającego. Wystawianie ofert jest bezpłatne, bez prowizji.',
    'Na start działamy w Wielkopolsce: powiat nowotomyski i Poznań.',
    'Styl: po polsku, na „Ty”, ciepło, po sąsiedzku, konkretnie. Krótkie zdania. Bez wykrzykników. Bez korpomowy.',
    'Zasady bezwzględne:',
    '- nie używaj słów: eko, bio, ekologiczny, organiczny;',
    '- nie wspominaj o winie, nalewkach, piwie ani żadnym alkoholu;',
    '- nie obiecuj „najtaniej” ani „taniej niż w sklepie” — mów o uczciwej cenie i świeżości;',
    '- NIE wymyślaj liczb, statystyk, cen, nazw gospodarstw, opinii ani cytatów — używaj wyłącznie faktów z briefu;',
    '- nie pisz „zweryfikowany sprzedawca”; nie używaj słów platforma, ekosystem, rewolucja;',
    '- działkowcom z ROD proponuj „oddam / wymienię”, nie „sprzedam”.',
  ].join('\n');

const ONLY_TEXT = 'Zwróć wyłącznie gotowy tekst posta — bez tytułu, bez komentarzy, bez cudzysłowów wokół całości.';

export const postMessages = (args: {
  brand: string;
  channel: MarketingChannel;
  title: string;
  brief: string;
  hasLink: boolean;
}): ChatMessage[] => {
  const spec = CHANNEL_SPECS[args.channel];
  const instruction = spec.instruction.replaceAll('{{brand}}', args.brand).replaceAll('{{brandTag}}', brandHashtag(args.brand));
  const linkRule = args.hasLink
    ? spec.clickableLink
      ? 'Wstaw dokładnie znacznik {{link}} tam, gdzie ma być link (podmienimy go na adres).'
      : 'Nie wstawiaj żadnego adresu ani znacznika {{link}}.'
    : 'Nie wstawiaj linku ani znacznika {{link}}.';
  return [
    { role: 'system', content: brandSystemPrompt(args.brand) },
    {
      role: 'user',
      content: [
        `Zadanie: ${instruction}`,
        linkRule,
        `Temat (do użytku wewnętrznego): ${args.title}`,
        `Brief z faktami:\n${args.brief}`,
        ONLY_TEXT,
      ].join('\n\n'),
    },
  ];
};

const GOALS = {
  help: 'Pomóż autorowi posta konkretną radą. Wspomnij o naszym projekcie tylko, jeśli naprawdę pasuje.',
  answer: 'Odpowiedz rzeczowo na pytanie z posta. Jeśli nasza mapa ofert pomaga, wspomnij o niej jednym zdaniem.',
  invite_sellers: 'Autor sprzedaje lub ma nadwyżki — zaproponuj, że może bezpłatnie wystawić ofertę u nas, żeby znaleźli go kupujący z okolicy.',
  invite_buyers: 'Autor szuka produktów od rolnika — podpowiedz, że na naszej mapie sprawdzi, co jest dostępne w okolicy.',
} as const;

/** Trzy propozycje odpowiedzi pod postem w grupie — zawsze z jawnym ujawnieniem, że to nasz projekt. */
export const replyMessages = (args: {
  brand: string;
  goal: keyof typeof GOALS;
  postText: string;
  groupName?: string;
}): ChatMessage[] => [
  { role: 'system', content: brandSystemPrompt(args.brand) },
  {
    role: 'user',
    content: [
      `Napisz 3 różne propozycje krótkiego komentarza (2–4 zdania każda) pod postem w lokalnej grupie na Facebooku${args.groupName ? ` „${args.groupName}”` : ''}.`,
      `Cel: ${GOALS[args.goal]}`,
      `Jeśli wspominasz o ${args.brand}, uczciwie zaznacz, że to Twój projekt (np. „robię ${args.brand}”). Bez linków — dodamy je ręcznie. Bez nachalnej reklamy.`,
      'Nie zwracaj się do autora po imieniu i nie powtarzaj danych osobowych z posta.',
      `Post:\n"""\n${args.postText}\n"""`,
      'Zwróć wyłącznie JSON: tablicę 3 stringów, np. ["…", "…", "…"].',
    ].join('\n\n'),
  },
];

/** Wyciąganie wydarzeń z tekstu strony / kanału RSS. */
export const radarMessages = (args: { today: string; sourceName: string; text: string }): ChatMessage[] => [
  {
    role: 'system',
    content:
      'Wyciągasz fakty o wydarzeniach z tekstu. Nie zgadujesz: jeśli czegoś nie ma w tekście, wpisujesz null. Odpowiadasz wyłącznie poprawnym JSON.',
  },
  {
    role: 'user',
    content: [
      `Dziś jest ${args.today}. Źródło: ${args.sourceName}.`,
      'Wypisz z tekstu WYDARZENIA, które dopiero się odbędą: jarmarki, festyny, targi, kiermasze, dożynki, dni otwarte, święta lokalne, warsztaty kulinarne, imprezy plenerowe, spotkania dla rolników.',
      'Pomiń zwykłe wiadomości, które nie są wydarzeniami.',
      'Zwróć wyłącznie JSON: [{"title": "…", "date": "YYYY-MM-DD" albo null, "place": "…" albo null, "url": "pełny adres" albo null, "summary": "do 200 znaków" albo null}]. Jeśli nie ma wydarzeń — [].',
      `Tekst:\n"""\n${args.text}\n"""`,
    ].join('\n\n'),
  },
];

/**
 * Wyciąga pierwszą tablicę JSON z odpowiedzi modelu — modele potrafią dodać wstęp
 * albo blok ```json```. Zwraca null, gdy nie ma poprawnej tablicy.
 */
export const parseJsonArray = (text: string): unknown[] | null => {
  const cleaned = text.replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(cleaned.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

/** Porządkuje tekst posta z modelu: zdejmuje otaczające cudzysłowy i podmienia {{link}}. */
export const finalizePostText = (raw: string, link: string | null): string => {
  let t = raw.trim().replace(/^["„”«»]+|["„”«»]+$/g, '').trim();
  t = link ? t.replaceAll('{{link}}', link) : t.replaceAll('{{link}}', '').replace(/[ \t]+\n/g, '\n');
  return t.trim();
};
