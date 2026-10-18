import { useState } from 'react';
import { SEASON_ITEMS, isInSeason, pickForMonth, type SeasonKey } from '../logic/seasons';
import { buildCatalogHref } from '../logic/catalogLink';
import { track } from '../../../core/analytics/track';

/**
 * „Co teraz dojrzewa” — żywy element /o-nas. Domyślny wybór zależy od BIEŻĄCEGO miesiąca,
 * więc strona wygląda inaczej w czerwcu (truskawki) i w październiku (dynie).
 */
export const useSeasonShowcase = (now: Date = new Date()) => {
  const month = now.getMonth() + 1;
  const [selectedKey, setSelectedKey] = useState<SeasonKey>(() => pickForMonth(SEASON_ITEMS, month).key);
  const selected = SEASON_ITEMS.find((i) => i.key === selectedKey) ?? SEASON_ITEMS[0];

  const select = (key: SeasonKey) => {
    setSelectedKey(key);
    track('lp_season_select', { item: key });
  };

  return {
    month,
    items: SEASON_ITEMS,
    selected,
    select,
    inSeasonNow: (key: SeasonKey) => {
      const item = SEASON_ITEMS.find((i) => i.key === key);
      return item ? isInSeason(item, month) : false;
    },
    catalogHref: buildCatalogHref({ q: selected.query, selfHarvest: selected.selfHarvest }),
  };
};
