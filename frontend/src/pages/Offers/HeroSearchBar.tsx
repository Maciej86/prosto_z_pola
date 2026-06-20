import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Combobox, Loader, useCombobox } from '@mantine/core';
import { X } from 'lucide-react';
import type { GeocodeResult } from '../../api/location';
import classes from './OffersPage.module.css';

/**
 * Pasek wyszukiwania w hero: fraza (`q`) + miejscowość z AUTOUZUPEŁNIANIEM (`loc`).
 * Wpisywanie w pole miejscowości pokazuje podpowiedzi geokodera (przez `onLocInput`,
 * debounce w hooku); wybór pozycji → `onSelectPlace` (ustawia punkt + promień). Enter /
 * „Szukaj" bez wyboru z listy → `onSubmit` (fallback: pierwszy wynik geokodera).
 * Rodzic remountuje komponent przez `key` na zmianie zastosowanych wartości, więc pola
 * synchronizują się z URL; „×" czyści pole i od razu zdejmuje filtr.
 */
export const HeroSearchBar = ({
  initialQ,
  initialLoc,
  resolving,
  suggestions,
  suggLoading,
  onSubmit,
  onLocInput,
  onSelectPlace,
  onClearQuery,
  onClearLocation,
  searchPlaceholder,
  locationPlaceholder,
}: {
  initialQ: string;
  initialLoc: string;
  resolving: boolean;
  suggestions: GeocodeResult[];
  suggLoading: boolean;
  onSubmit: (q: string, loc: string) => void;
  onLocInput: (text: string) => void;
  onSelectPlace: (r: GeocodeResult) => void;
  onClearQuery: () => void;
  onClearLocation: () => void;
  searchPlaceholder?: string;
  locationPlaceholder?: string;
}) => {
  const { t } = useTranslation();
  const [q, setQ] = useState(initialQ);
  const [loc, setLoc] = useState(initialLoc);
  const combobox = useCombobox();

  const options = suggestions.map((r, i) => (
    <Combobox.Option value={String(i)} key={`${r.lat},${r.lng}-${i}`}>
      {r.label}
    </Combobox.Option>
  ));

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
          placeholder={searchPlaceholder ?? t('browse.hero.searchPlaceholder')}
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

      <Combobox
        store={combobox}
        classNames={{ dropdown: classes.suggestDropdown }}
        onOptionSubmit={(val) => {
          const r = suggestions[Number(val)];
          if (r) {
            setLoc(r.label);
            onSelectPlace(r);
          }
          combobox.closeDropdown();
        }}
      >
        <Combobox.Target>
          <div className={`${classes.searchField} ${classes.searchFieldLoc}`}>
            <span className={classes.ico}>📍</span>
            <input
              type="text"
              placeholder={locationPlaceholder ?? t('browse.hero.locationPlaceholder')}
              value={loc}
              onChange={(e) => {
                const v = e.currentTarget.value;
                setLoc(v);
                onLocInput(v);
                if (v.trim().length >= 2) combobox.openDropdown();
                else combobox.closeDropdown();
              }}
              onFocus={() => {
                if (suggestions.length > 0) combobox.openDropdown();
              }}
            />
            {loc && (
              <button
                type="button"
                className={classes.clearField}
                aria-label={t('browse.hero.clearLocation')}
                onClick={() => {
                  setLoc('');
                  combobox.closeDropdown();
                  onClearLocation();
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>
        </Combobox.Target>

        <Combobox.Dropdown>
          <Combobox.Options>
            {suggLoading ? (
              <Combobox.Empty>
                <Loader size="xs" mr={6} /> {t('browse.hero.locationSearching')}
              </Combobox.Empty>
            ) : options.length > 0 ? (
              options
            ) : (
              <Combobox.Empty>{t('browse.hero.locationEmpty')}</Combobox.Empty>
            )}
          </Combobox.Options>
        </Combobox.Dropdown>
      </Combobox>

      <Button type="submit" color="tomato" radius="xl" className={classes.searchBtn} loading={resolving}>
        {t('browse.hero.searchCta')}
      </Button>
    </form>
  );
};
