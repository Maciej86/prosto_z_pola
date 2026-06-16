import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@mantine/core';
import { X } from 'lucide-react';
import classes from './OffersPage.module.css';

/**
 * Pasek wyszukiwania w hero (fraza + miejscowość). Sterowany lokalnym stanem — dzięki temu
 * „×" pojawia się, gdy pole ma treść. Rodzic remountuje komponent przez `key` na zmianie
 * zastosowanych wartości (cofanie w przeglądarce / wyczyszczenie), więc pola synchronizują się
 * z URL. „×" czyści pole i OD RAZU zdejmuje filtr — powrót do pełnej oferty.
 */
export const HeroSearchBar = ({
  initialQ,
  initialLoc,
  resolving,
  onSubmit,
  onClearQuery,
  onClearLocation,
}: {
  initialQ: string;
  initialLoc: string;
  resolving: boolean;
  onSubmit: (q: string, loc: string) => void;
  onClearQuery: () => void;
  onClearLocation: () => void;
}) => {
  const { t } = useTranslation();
  const [q, setQ] = useState(initialQ);
  const [loc, setLoc] = useState(initialLoc);

  return (
    <form
      className={classes.searchbar}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(q.trim(), loc);
      }}
    >
      <div className={classes.searchField}>
        <span className={classes.ico}>🔍</span>
        <input
          type="text"
          placeholder={t('browse.hero.searchPlaceholder')}
          value={q}
          onChange={(e) => setQ(e.currentTarget.value)}
        />
        {q && (
          <button
            type="button"
            className={classes.clearField}
            aria-label={t('browse.hero.clearSearch')}
            onClick={() => {
              setQ('');
              onClearQuery();
            }}
          >
            <X size={15} />
          </button>
        )}
      </div>

      <div className={classes.searchSep} />

      <div className={`${classes.searchField} ${classes.searchFieldLoc}`}>
        <span className={classes.ico}>📍</span>
        <input
          type="text"
          placeholder={t('browse.hero.locationPlaceholder')}
          value={loc}
          onChange={(e) => setLoc(e.currentTarget.value)}
        />
        {loc && (
          <button
            type="button"
            className={classes.clearField}
            aria-label={t('browse.hero.clearLocation')}
            onClick={() => {
              setLoc('');
              onClearLocation();
            }}
          >
            <X size={15} />
          </button>
        )}
      </div>

      <Button type="submit" color="tomato" radius="xl" className={classes.searchBtn} loading={resolving}>
        {t('browse.hero.searchCta')}
      </Button>
    </form>
  );
};
