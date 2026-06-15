/**
 * Polska odmiana rzeczowników jednostek przez liczebnik (1 / 2–4 / 5+).
 * Te same formy co na froncie (frontend/src/core/format/units.ts) — jeśli zmieniasz
 * jedno, zmień drugie. Używane w mailach (ilości w rezerwacji).
 */
const PL_PLURAL = new Intl.PluralRules('pl-PL');

// [one, few, many] — mianownik dla liczebników (1 pęczek / 2 pęczki / 5 pęczków).
const UNIT_FORMS: Record<string, [string, string, string]> = {
  kg: ['kilogram', 'kilogramy', 'kilogramów'],
  piece: ['sztuka', 'sztuki', 'sztuk'],
  bunch: ['pęczek', 'pęczki', 'pęczków'],
  package: ['opakowanie', 'opakowania', 'opakowań'],
};

/** Liczba + odmieniony rzeczownik, np. „8 pęczków". Nieznany slug → `${qty} ${fallback}`. */
export const formatQuantityPl = (qty: number, unitSlug: string, fallback: string): string => {
  const forms = UNIT_FORMS[unitSlug];
  if (!forms) return `${qty} ${fallback}`;
  const cat = PL_PLURAL.select(qty);
  const form = cat === 'one' ? forms[0] : cat === 'few' ? forms[1] : forms[2];
  return `${qty} ${form}`;
};
