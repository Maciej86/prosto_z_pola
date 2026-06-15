/**
 * Polska odmiana rzeczowników jednostek przez liczebnik (1 / 2–4 / 5+).
 * Reguły z `Intl.PluralRules('pl')`; ilości w rezerwacjach są całkowite.
 * Te same formy co w backendzie (backend/src/lib/units-pl.ts) — zmieniasz jedno, zmień drugie.
 */
const PL_PLURAL = new Intl.PluralRules('pl-PL');

// [one, few, many] — mianownik dla liczebników (1 pęczek / 2 pęczki / 5 pęczków).
const UNIT_FORMS: Record<string, [string, string, string]> = {
  kg: ['kilogram', 'kilogramy', 'kilogramów'],
  piece: ['sztuka', 'sztuki', 'sztuk'],
  bunch: ['pęczek', 'pęczki', 'pęczków'],
  package: ['opakowanie', 'opakowania', 'opakowań'],
};

/** Sam odmieniony rzeczownik jednostki, np. 8 → „pęczków". Nieznany slug → `fallback`. */
export const unitNoun = (qty: number, unitSlug: string, fallback: string): string => {
  const forms = UNIT_FORMS[unitSlug];
  if (!forms) return fallback;
  const cat = PL_PLURAL.select(qty);
  return cat === 'one' ? forms[0] : cat === 'few' ? forms[1] : forms[2];
};

/** Liczba + odmieniony rzeczownik, np. „8 pęczków", „2 kilogramy", „1 sztuka". */
export const formatQuantity = (qty: number, unitSlug: string, fallback: string): string =>
  `${qty} ${unitNoun(qty, unitSlug, fallback)}`;
