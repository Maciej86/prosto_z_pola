import type { MarketingChannel } from '../../config/schemas.js';

// Wspólna wiedza o kanałach: jak liczyć długość, limity, skąd UTM, jak pisać.

export interface ChannelSpec {
  /** Twardy limit znaków platformy (null = praktycznie brak). */
  maxChars: number | null;
  /** Wartość utm_source dla linków z tego kanału. */
  utmSource: string;
  /** Czy link w treści jest klikalny (Instagram: nie — „link w bio”). */
  clickableLink: boolean;
  /** Instrukcja dla modelu AI — styl i długość pod platformę. */
  instruction: string;
}

export const CHANNEL_SPECS: Record<MarketingChannel, ChannelSpec> = {
  facebook_page: {
    maxChars: null,
    utmSource: 'facebook',
    clickableLink: true,
    instruction:
      'Post na stronę marki na Facebooku. 300–600 znaków, 1–3 krótkie akapity. Najwyżej 2 emoji. Bez hashtagów albo najwyżej 2. Link {{link}} w ostatnim zdaniu.',
  },
  instagram: {
    maxChars: 2200,
    utmSource: 'instagram',
    clickableLink: false,
    instruction:
      'Opis pod zdjęcie na Instagramie. 300–900 znaków. Linki nie są klikalne, więc napisz „link w profilu” i NIE wstawiaj adresu. Na końcu, w osobnej linii, 5–8 polskich hashtagów (np. #samozbiory #odrolnika #wielkopolska {{brandTag}}).',
  },
  linkedin: {
    maxChars: 3000,
    utmSource: 'linkedin',
    clickableLink: true,
    instruction:
      'Post na LinkedIn z profilu twórcy projektu, w pierwszej osobie (buduje projekt po godzinach). 600–1200 znaków, rzeczowo: jeden fakt, lekcja albo liczba z briefu. Link {{link}} na końcu. Najwyżej 3 hashtagi.',
  },
  x: {
    maxChars: 280,
    utmSource: 'x',
    clickableLink: true,
    instruction:
      'Post na X (Twitter). Razem z linkiem MAKSYMALNIE 250 znaków. Jedno konkretne zdanie lub dwa. Link {{link}} na końcu. Najwyżej 2 hashtagi.',
  },
  facebook_group: {
    maxChars: null,
    utmSource: 'facebook-group',
    clickableLink: true,
    instruction:
      'Post do lokalnej grupy na Facebooku. Pisz jak pomocny sąsiad, nie jak reklama: daj konkretną wartość (co dojrzało, gdzie i jak kupić od rolnika, jak oddać nadwyżki). W jednym zdaniu uczciwie zaznacz, że to Twój projekt ({{brand}}). 300–700 znaków, bez hashtagów. Link {{link}} na końcu.',
  },
};

/** Długość tekstu tak, jak liczy ją platforma (X liczy każdy link jako 23 znaki). */
export const channelLength = (channel: MarketingChannel, text: string): number => {
  if (channel !== 'x') return [...text].length;
  return [...text.replace(/https?:\/\/\S+/g, 'x'.repeat(23))].length;
};

/**
 * Link do naszej strony z UTM dla danego kanału, np.
 * https://zielonamiedza.pl/sprzedawaj?dla=ogrodek&utm_source=facebook&utm_medium=social&utm_campaign=kgw-2027
 */
export const buildChannelLink = (
  appUrl: string,
  linkPath: string,
  channel: MarketingChannel,
  campaign: string | null,
): string => {
  const url = new URL(linkPath, appUrl);
  // Obrona-w-głąb: ścieżka „//obca.pl/x” zbudowałaby link do OBCEJ domeny — nigdy nie wychodzimy poza naszą.
  if (url.origin !== new URL(appUrl).origin) throw new Error('Link poza naszą domeną');
  url.searchParams.set('utm_source', CHANNEL_SPECS[channel].utmSource);
  url.searchParams.set('utm_medium', 'social');
  if (campaign) url.searchParams.set('utm_campaign', campaign);
  return url.toString();
};

/** Hashtag marki z nazwy: „Prosto z Pola” → #prostozpola (bez polskich znaków i spacji). */
export const brandHashtag = (brand: string): string =>
  `#${brand
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .replace(/[^A-Za-z0-9]/g, '')
    .toLowerCase()}`;
