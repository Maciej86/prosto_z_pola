// Kalkulator „skup kontra Twoja cena” (żywy element strony /sprzedawaj).
// Ceny skupu ze źródłami — patrz docs/marketing/01-analiza.md (sekcja 1.2).
// To rachunek na liczbach podanych przez użytkownika, NIE obietnica sprzedaży.

export type YieldProduct = 'jablka' | 'ziemniaki';

export interface BuyPrice {
  /** Cena skupu w zł/kg. */
  perKg: number;
  /** Link do źródła ceny. */
  source: string;
}

export const BUY_PRICES: Record<YieldProduct, BuyPrice> = {
  // Jabłka przemysłowe: 0,60 zł/kg w skupach, poł. X 2026 (sad24.pl — stawka podana wprost w artykule).
  jablka: {
    perKg: 0.6,
    source:
      'https://www.sad24.pl/sady/koniec-wspolnego-frontu-niskich-cen-pierwsze-przetwornie-podnosza-stawki-za-jablka-przemyslowe-2692945',
  },
  // Ziemniaki: 15–20 gr/kg w sezonie 2025 (Tygodnik Poradnik Rolniczy).
  ziemniaki: {
    perKg: 0.2,
    source:
      'https://www.tygodnik-rolniczy.pl/wiadomosci-rolnicze/komenatrze-rolnikow/ziemniaki-po-15-groszy-i-nikt-ich-nie-chce-rolnicy-moze-zawieziemy-je-ministrowi-2648263',
  },
};

export const MAX_KG = 100_000;
export const MAX_PRICE = 1_000;

/** Parsuje wpisaną liczbę (akceptuje przecinek), zwraca liczbę w zakresie [0, max] albo 0. */
export const parseAmount = (raw: string, max: number): number => {
  const n = Number(raw.replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(n, max);
};

export interface YieldResult {
  /** Ile zapłaciłby skup (zł). */
  buyTotal: number;
  /** Ile przy cenie sprzedającego (zł). */
  ownTotal: number;
  /** Różnica (zł), może być ujemna. */
  difference: number;
}

/** Zaokrąglenie do pełnych złotych — kalkulator pokazuje rząd wielkości, nie grosze. */
const zl = (v: number) => Math.round(v);

export const computeYield = (kg: number, ownPricePerKg: number, buyPricePerKg: number): YieldResult => {
  const buyTotal = zl(kg * buyPricePerKg);
  const ownTotal = zl(kg * ownPricePerKg);
  return { buyTotal, ownTotal, difference: ownTotal - buyTotal };
};
