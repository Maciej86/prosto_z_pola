import { useTranslation } from 'react-i18next';
import type { Category } from '../../../types/models';
import { ICON_CRATE, ICON_SELF } from '../../../components/pickupIcons';
import classes from './OffersPage.module.css';

const DISTANCES = [5, 25, 50, 100] as const;

/**
 * Panel filtrów katalogu — WYŁĄCZNIE prezentacja (na razie bez logiki filtrowania).
 * Reużywany w dwóch miejscach: jako karta w sidebarze (desktop) i „goło” w szufladzie
 * mobilnej (`bare`). Kategorie przychodzą z API (z ikonami), reszta to statyczne pola.
 */
export const OffersFilters = ({
  categories,
  bare = false,
}: {
  categories: Category[];
  bare?: boolean;
}) => {
  const { t } = useTranslation();

  return (
    <div className={`${classes.filters} ${bare ? classes.filtersBare : ''}`}>
      {!bare && (
        <div className={classes.filtersHead}>
          <h2>{t('browse.filters.title')}</h2>
          <button type="button" className={classes.filtersClear}>
            {t('browse.filters.clear')}
          </button>
        </div>
      )}

      {/* Sposób odbioru (treści jak w dodawaniu oferty) */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('browse.filters.pickup.label')}</h3>
        <label className={classes.fcheck}>
          <input type="checkbox" />
          <span>
            {ICON_CRATE} {t('browse.filters.pickup.crate')}
          </span>
        </label>
        <label className={classes.fcheck}>
          <input type="checkbox" />
          <span>
            {ICON_SELF} {t('browse.filters.pickup.selfHarvest')}
          </span>
        </label>
      </div>

      {/* Kategorie (wielokrotny wybór, z ikonami) */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('browse.filters.categories.label')}</h3>
        {categories.map((c) => (
          <label key={c.id} className={classes.fcheck}>
            <input type="checkbox" />
            <span>
              {c.icon} {c.name}
            </span>
          </label>
        ))}
      </div>

      {/* Odległość */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('browse.filters.distance.label')}</h3>
        <div className={classes.seg}>
          {DISTANCES.map((d, i) => (
            <button
              key={d}
              type="button"
              className={`${classes.segOpt} ${i === 1 ? classes.segOptActive : ''}`}
            >
              {/* klucz dynamiczny → `as never` (wzorzec repo dla nieliterałowych kluczy t()) */}
              {t(`browse.filters.distance.options.${d}` as never)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
