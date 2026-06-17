/**
 * Polska odmiana rzeczowników jednostek przez liczebnik (1 / 2–4 / 5+).
 * DANE (formy mianownika) pochodzą z bazy i podróżują z wierszem oferty/rezerwacji
 * (pole `unitForms`); tutaj zostaje tylko REGUŁA językowa — `Intl.PluralRules('pl')`
 * wybiera właściwą z trzech form. Ilości w rezerwacjach są całkowite.
 */
const PL_PLURAL = new Intl.PluralRules('pl-PL');

/** Trzy formy mianownika rzeczownika jednostki (1 pęczek / 2 pęczki / 5 pęczków). */
export interface UnitForms {
  one: string;
  few: string;
  many: string;
}

/** Sam odmieniony rzeczownik jednostki, np. 8 → „pęczków". Brak form → `fallback`. */
export const unitNoun = (qty: number, forms: UnitForms | null, fallback: string): string => {
  if (!forms) return fallback;
  const cat = PL_PLURAL.select(qty);
  return cat === 'one' ? forms.one : cat === 'few' ? forms.few : forms.many;
};

/**
 * Liczba + odmieniony rzeczownik, np. „8 pęczków", „2 kilogramy", „1,5 kilograma".
 * Ułamki formatujemy po polsku (przecinek) — spójnie z `packageContents`/cenami;
 * dla liczb całkowitych `replace` nie zmienia nic.
 */
export const formatQuantity = (qty: number, forms: UnitForms | null, fallback: string): string =>
  `${String(qty).replace('.', ',')} ${unitNoun(qty, forms, fallback)}`;

/**
 * Zawartość opakowania do nawiasu przy cenie „za opakowanie", np. „0,9 kg" / „12 szt.".
 * Zwraca `null`, gdy jednostka oferty nie jest opakowaniem (brak `amount`/`unit`).
 * Krótką etykietę jednostki (kg/szt.) podaje wywołujący przez `shortUnit` (i18n).
 */
export const packageContents = (
  amount: number | null | undefined,
  unit: 'kg' | 'piece' | null | undefined,
  shortUnit: (u: 'kg' | 'piece') => string,
): string | null => {
  if (amount == null || unit == null) return null;
  return `${String(amount).replace('.', ',')} ${shortUnit(unit)}`;
};
