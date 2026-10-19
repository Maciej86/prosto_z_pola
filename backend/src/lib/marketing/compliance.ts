import type { MarketingChannel } from '../../config/schemas.js';
import { CHANNEL_SPECS, channelLength } from './channels.js';

// Kontrola zgodności treści z zasadami marki i prawem (plan 04, §2 „Zasady zgodności”).
// `block` = nie da się zaakceptować posta, dopóki tekst tego zawiera;
// `warn`  = do sprawdzenia przez człowieka (np. liczba bez źródła, wykrzyknik).

export type IssueCode =
  | 'eco'
  | 'alcohol'
  | 'alcoholMaybe'
  | 'cheapest'
  | 'verified'
  | 'jargon'
  | 'exclamation'
  | 'numbers'
  | 'rodSale'
  | 'length'
  | 'disclosure'
  | 'empty';

export interface ComplianceIssue {
  code: IssueCode;
  severity: 'block' | 'warn';
  /** Fragment tekstu, który wywołał regułę (do podświetlenia w panelu). */
  match?: string;
}

interface Rule {
  code: IssueCode;
  severity: 'block' | 'warn';
  re: RegExp;
}

// \p{L} zamiast \b — polskie litery (ą, ł…) nie są „słowem” dla \b w JS.
const word = (body: string) => new RegExp(`(?<!\\p{L})(?:${body})(?!\\p{L})`, 'iu');

// Złożenia z „eko-/bio-” w znaczeniu żywności (bioróżnorodność czy ekonomia NIE są tu łapane).
const ECO_COMPOUND = '(?:eko|bio)-?(?:produkt|żywnoś|zywnos|warzyw|owoc|rolni|gospodar|jaj|mięs|mies|mi[oó]d|ser|chleb|sklep|bazar|targ|uprawa|upraw)\\p{L}*';

const RULES: Rule[] = [
  // „eko”, „bio”, „ekologiczny” — terminy chronione w UE (rozp. 2018/848) dla żywności.
  { code: 'eco', severity: 'block', re: word(`eko|bio|eko-\\p{L}+|bio-\\p{L}+|ekologi\\p{L}*|organiczn\\p{L}*|${ECO_COMPOUND}`) },
  // Alkohol — zakaz reklamy i promocji; nalewki domowe nielegalne. „piw-” bez piwnicy i piwonii.
  {
    code: 'alcohol',
    severity: 'block',
    re: word('alkohol\\p{L}*|nalewk\\p{L}*|wódk\\p{L}*|wódecz\\p{L}*|bimb\\p{L}*|piw(?!nic|on)\\p{L}*|cydr\\p{L}*|likier\\p{L}*|likieru|śliwowic\\p{L}*|spirytus\\p{L}*|okowit\\p{L}*|wiśniówk\\p{L}*|mi[oó]d\\p{L}*\\s+pitn\\p{L}*'),
  },
  // „wino/wina” bywa też „winą” (to nie twoja wina) — tylko ostrzeżenie.
  { code: 'alcoholMaybe', severity: 'warn', re: word('win[oaeuy]|winem|winnic\\p{L}*|winiarn\\p{L}*') },
  { code: 'cheapest', severity: 'block', re: /najta(?:ni|ń)\p{L}*|taniej\s+niż\s+w\s+(?:sklep|marke[tc]|dyskont|supermarke[tc]|hipermarke[tc]|biedron|lidl)\p{L}*/iu },
  { code: 'verified', severity: 'warn', re: /zweryfikowan\p{L}*/iu },
  { code: 'jargon', severity: 'warn', re: word('platform\\p{L}*|ekosystem\\p{L}*|rewolucj\\p{L}*') },
  { code: 'exclamation', severity: 'warn', re: /!/ },
  // Liczby, procenty i ceny — „zero zmyślonych liczb”: każda wymaga źródła lub danych z aplikacji.
  { code: 'numbers', severity: 'warn', re: /\d[\d\s,.]*\s?(?:%|proc\p{L}*|tys\.?|mln|zł|gr(?!\p{L}))/iu },
];

/** Frazy dozwolone mimo słów z listy (np. „link w bio” na Instagramie to nie „bio” żywności). */
const ALLOWED_PHRASES = /(?:link\p{L}*|adres\p{L}*)\s+(?:jest\s+)?w\s+bio(?!\p{L})/giu;

/**
 * Czy tekst wymienia markę — także w odmianie. Jednowyrazowa marka zakończona samogłoską odmienia się
 * („Targowo” → „w Targowie”, „z Targowa”), więc porównujemy temat (bez ostatniej litery) + krótką
 * końcówkę. Nazwy wielowyrazowe porównujemy dosłownie.
 */
const mentionsBrand = (text: string, brand: string): boolean => {
  const b = brand.trim();
  if (/^\p{L}{5,}$/u.test(b) && /[aeiouy]$/i.test(b)) {
    const stem = b.slice(0, -1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<!\\p{L})${stem}\\p{L}{0,3}(?!\\p{L})`, 'iu').test(text);
  }
  return text.toLowerCase().includes(b.toLowerCase());
};

/** Sprawdza tekst wariantu. `brand` — do kontroli, czy post w grupie ujawnia, że to nasz projekt. */
export const checkCompliance = (channel: MarketingChannel, text: string, brand: string): ComplianceIssue[] => {
  const issues: ComplianceIssue[] = [];
  if (text.trim() === '') return [{ code: 'empty', severity: 'block' }];

  const checked = text.replace(ALLOWED_PHRASES, ' ');
  for (const rule of RULES) {
    const m = checked.match(rule.re);
    if (m) issues.push({ code: rule.code, severity: rule.severity, match: m[0].trim() });
  }

  // Działki ROD: „oddam / wymienię”, nie „sprzedam” (status prawny sprzedaży z ROD niejasny).
  if (/(?<!\p{L})ROD(?!\p{L})|ogr[oó]d\p{L}*\s+działkow\p{L}*/iu.test(text) && /sprzeda\p{L}*/iu.test(text)) {
    issues.push({ code: 'rodSale', severity: 'warn' });
  }

  const max = CHANNEL_SPECS[channel].maxChars;
  if (max !== null && channelLength(channel, text) > max) issues.push({ code: 'length', severity: 'block' });

  // Kryptoreklama to nieuczciwa praktyka — w grupie piszemy jawnie, że to nasz projekt.
  if (channel === 'facebook_group' && !mentionsBrand(text, brand)) {
    issues.push({ code: 'disclosure', severity: 'warn' });
  }
  return issues;
};

export const hasBlockingIssues = (issues: ComplianceIssue[]): boolean => issues.some((i) => i.severity === 'block');
