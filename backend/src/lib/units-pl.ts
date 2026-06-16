/**
 * Polska odmiana rzeczowników jednostek przez liczebnik (1 / 2–4 / 5+).
 * DANE (formy mianownika) pochodzą z bazy (kolumny units.name_one/few/many) i są
 * przekazywane jako `forms`; tutaj zostaje tylko REGUŁA językowa — `Intl.PluralRules('pl')`
 * wybiera właściwą z trzech form. Używane w mailach (ilości w rezerwacji).
 */
const PL_PLURAL = new Intl.PluralRules('pl-PL');

/** Trzy formy mianownika rzeczownika jednostki (1 pęczek / 2 pęczki / 5 pęczków). */
export interface UnitForms {
  one: string;
  few: string;
  many: string;
}

/** Liczba + odmieniony rzeczownik, np. „8 pęczków". Brak form → `${qty} ${fallback}`. */
export const formatQuantityPl = (qty: number, forms: UnitForms | null, fallback: string): string => {
  if (!forms) return `${qty} ${fallback}`;
  const cat = PL_PLURAL.select(qty);
  const form = cat === 'one' ? forms.one : cat === 'few' ? forms.few : forms.many;
  return `${qty} ${form}`;
};
