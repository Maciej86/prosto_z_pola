// Kalendarz sezonów do sekcji „Co teraz dojrzewa” (żywy element strony /o-nas).
// Miesiące wg researchu rynku (docs/marketing/01-analiza.md, sezonowość PL).
// Teksty (nazwy, opisy) siedzą w i18n pod `landing.season.items.<key>`.

import type { LandingImageKey } from './images';

export type SeasonKey = 'truskawki' | 'maliny' | 'ziemniaki' | 'jablka' | 'dynie' | 'miod' | 'sloiki';

export interface SeasonItem {
  key: SeasonKey;
  /** Miesiące (1–12), w których produkt jest dostępny prosto od wytwórcy. */
  months: readonly number[];
  image: LandingImageKey;
  /** Fraza do wyszukiwarki katalogu. */
  query: string;
  /** Czy typowo jest samozbiór. */
  selfHarvest: boolean;
}

const ALL_YEAR = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export const SEASON_ITEMS: readonly SeasonItem[] = [
  { key: 'truskawki', months: [5, 6, 7], image: 'truskawki-dlonie', query: 'truskawki', selfHarvest: true },
  { key: 'maliny', months: [7, 8], image: 'maliny', query: 'maliny', selfHarvest: true },
  { key: 'ziemniaki', months: [7, 8, 9, 10], image: 'ziemniaki', query: 'ziemniaki', selfHarvest: false },
  { key: 'jablka', months: [8, 9, 10], image: 'jablon', query: 'jabłka', selfHarvest: true },
  { key: 'dynie', months: [9, 10], image: 'dynie-pole', query: 'dynie', selfHarvest: true },
  { key: 'miod', months: ALL_YEAR, image: 'miod-sloik', query: 'miód', selfHarvest: false },
  { key: 'sloiki', months: ALL_YEAR, image: 'przetwory', query: 'słoik', selfHarvest: false },
];

export const isInSeason = (item: SeasonItem, month: number): boolean => item.months.includes(month);

/**
 * Domyślny wybór na dany miesiąc: produkt w sezonie o NAJKRÓTSZYM oknie
 * (najbardziej „teraz albo nigdy”), przy remisie pierwszy z listy.
 * Poza sezonami owoców zostają produkty całoroczne (miód, słoiki).
 */
export const pickForMonth = (items: readonly SeasonItem[], month: number): SeasonItem => {
  const inSeason = items.filter((i) => isInSeason(i, month));
  if (inSeason.length === 0) return items[0];
  return inSeason.reduce((best, i) => (i.months.length < best.months.length ? i : best));
};
