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

const RULES: Rule[] = [
  // „eko”, „bio”, „ekologiczny” — terminy chronione w UE (rozp. 2018/848) dla żywności.
  { code: 'eco', severity: 'block', re: word('eko|bio|eko-\\p{L}*|bio-\\p{L}*|ekologiczn\\p{L}*|organiczn\\p{L}*') },
  // Alkohol — zakaz reklamy i promocji (poza piwem też ryzyko); nalewki domowe nielegalne.
  { code: 'alcohol', severity: 'block', re: word('alkohol\\p{L}*|nalewk\\p{L}*|wódk\\p{L}*|wódecz\\p{L}*|bimb\\p{L}*|piw\\p{L}*|cydr\\p{L}*|miod\\p{L}* pitn\\p{L}*') },
  // „wino/wina” bywa też „winą” (to nie twoja wina) — tylko ostrzeżenie.
  { code: 'alcoholMaybe', severity: 'warn', re: word('win[oaeuy]|winem|winnic\\p{L}*|winiarn\\p{L}*') },
  { code: 'cheapest', severity: 'block', re: /najtani\p{L}*|taniej niż w sklepie/iu },
  { code: 'verified', severity: 'warn', re: /zweryfikowan\p{L}*/iu },
  { code: 'jargon', severity: 'warn', re: word('platform\\p{L}*|ekosystem\\p{L}*|rewolucj\\p{L}*') },
  { code: 'exclamation', severity: 'warn', re: /!/ },
  // Liczby i procenty — „zero zmyślonych liczb”: każda liczba wymaga źródła lub danych z aplikacji.
  { code: 'numbers', severity: 'warn', re: /\d[\d\s,.]*\s?(?:%|proc\p{L}*|tys\.?|mln)/iu },
];

/** Sprawdza tekst wariantu. `brand` — do kontroli, czy post w grupie ujawnia, że to nasz projekt. */
export const checkCompliance = (channel: MarketingChannel, text: string, brand: string): ComplianceIssue[] => {
  const issues: ComplianceIssue[] = [];
  if (text.trim() === '') return [{ code: 'empty', severity: 'block' }];

  for (const rule of RULES) {
    const m = text.match(rule.re);
    if (m) issues.push({ code: rule.code, severity: rule.severity, match: m[0].trim() });
  }

  // Działki ROD: „oddam / wymienię”, nie „sprzedam” (status prawny sprzedaży z ROD niejasny).
  if (/(?<!\p{L})ROD(?!\p{L})|ogrod\p{L}* działkow\p{L}*/u.test(text) && /sprzeda\p{L}*/iu.test(text)) {
    issues.push({ code: 'rodSale', severity: 'warn' });
  }

  const max = CHANNEL_SPECS[channel].maxChars;
  if (max !== null && channelLength(channel, text) > max) issues.push({ code: 'length', severity: 'block' });

  // Kryptoreklama to nieuczciwa praktyka — w grupie piszemy jawnie, że to nasz projekt.
  if (channel === 'facebook_group' && !text.toLowerCase().includes(brand.toLowerCase())) {
    issues.push({ code: 'disclosure', severity: 'warn' });
  }
  return issues;
};

export const hasBlockingIssues = (issues: ComplianceIssue[]): boolean => issues.some((i) => i.severity === 'block');
