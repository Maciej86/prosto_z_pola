import type { Dispatch, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Center, Loader } from '@mantine/core';
import { SlidersHorizontal } from 'lucide-react';
import type { Category } from '../../types/models';
import { ICON_CRATE, ICON_SELF } from '../../components/pickupIcons';
import { hasAnyPending, type PendingState } from './filterDraft';
import classes from './OffersPage.module.css';

const DISTANCES = [10, 25, 50, 100] as const;

/**
 * Panel filtrów katalogu — STEROWANY: stan roboczy (`pending`) trzyma rodzic (OffersPage)
 * i przekazuje przez propsy, dzięki czemu panel w sidebarze i w mobilnej szufladzie
 * współdzielą te same zaznaczenia. „Filtruj" zatwierdza je do URL (`onApply`), „Wyczyść"
 * resetuje (`onClear`). Segment odległości aktywny tylko gdy jest punkt (`hasPoint`).
 */
export const OffersFilters = ({
  categories,
  pending,
  setPending,
  hasPoint,
  categoriesLoading = false,
  applying = false,
  bare = false,
  onApply,
  onClear,
}: {
  categories: Category[];
  pending: PendingState;
  setPending: Dispatch<SetStateAction<PendingState>>;
  hasPoint: boolean;
  categoriesLoading?: boolean;
  applying?: boolean;
  bare?: boolean;
  onApply: () => void;
  onClear: () => void;
}) => {
  const { t } = useTranslation();
  const active = hasAnyPending(pending);

  const toggleCat = (slug: string) =>
    setPending((p) => ({
      ...p,
      cats: p.cats.includes(slug) ? p.cats.filter((s) => s !== slug) : [...p.cats, slug],
    }));

  return (
    <div className={`${classes.filters} ${bare ? classes.filtersBare : ''}`}>
      {!bare && (
        <div className={classes.filtersHead}>
          <h2>{t('browse.filters.title')}</h2>
          <button type="button" className={classes.filtersClear} onClick={onClear}>
            {t('browse.filters.clear')}
          </button>
        </div>
      )}

      {/* Sposób odbioru */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('browse.filters.pickup.label')}</h3>
        <label className={classes.fcheck}>
          <input
            type="checkbox"
            checked={pending.pickupCrate}
            onChange={(e) => setPending((p) => ({ ...p, pickupCrate: e.currentTarget.checked }))}
          />
          <span>
            {ICON_CRATE} {t('browse.filters.pickup.crate')}
          </span>
        </label>
        <label className={classes.fcheck}>
          <input
            type="checkbox"
            checked={pending.pickupSelfHarvest}
            onChange={(e) =>
              setPending((p) => ({ ...p, pickupSelfHarvest: e.currentTarget.checked }))
            }
          />
          <span>
            {ICON_SELF} {t('browse.filters.pickup.selfHarvest')}
          </span>
        </label>
      </div>

      {/* Kategorie */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('browse.filters.categories.label')}</h3>
        {categoriesLoading ? (
          <Center py="sm">
            <Loader color="forest" size="sm" />
          </Center>
        ) : (
          categories.map((c) => (
            <label key={c.id} className={classes.fcheck}>
              <input
                type="checkbox"
                checked={pending.cats.includes(c.slug)}
                onChange={() => toggleCat(c.slug)}
              />
              <span>
                {c.icon} {c.name}
              </span>
            </label>
          ))
        )}
      </div>

      {/* Odległość — aktywna tylko z punktem odniesienia */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('browse.filters.distance.label')}</h3>
        {hasPoint ? (
          <div className={classes.seg}>
            {DISTANCES.map((d) => (
              <button
                key={d}
                type="button"
                className={`${classes.segOpt} ${pending.km === d ? classes.segOptActive : ''}`}
                onClick={() => setPending((p) => ({ ...p, km: p.km === d ? null : d }))}
              >
                {t(`browse.filters.distance.options.${d}` as never)}
              </button>
            ))}
          </div>
        ) : (
          <p className={classes.distanceHint}>{t('browse.filters.distance.needLocation')}</p>
        )}
      </div>

      <Button
        fullWidth
        size="md"
        color="forest.8"
        radius="md"
        mt="md"
        leftSection={<SlidersHorizontal size={18} />}
        loading={applying && active}
        disabled={!active}
        onClick={onApply}
      >
        {t('browse.filters.apply')}
      </Button>

      {/* W szufladzie mobilnej nie ma nagłówka z „Wyczyść" — dajemy go pod „Filtruj". */}
      {bare && active && (
        <Button fullWidth variant="subtle" color="tomato" radius="md" mt="xs" onClick={onClear}>
          {t('browse.filters.clear')}
        </Button>
      )}
    </div>
  );
};
