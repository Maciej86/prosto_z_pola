import { useTranslation } from 'react-i18next';
import { Button } from '@mantine/core';
import type { Category, OfferInput, Unit } from '../../types/models';
import classes from './AddOfferTab.module.css';

/** Cena sformatowana po polsku (2,40). null/0 → null. */
const fmtPrice = (v: number | null): string | null =>
  v == null || v <= 0 ? null : v.toFixed(2).replace('.', ',');

/**
 * Karta oferty „tak, jak zobaczy ją klient" — czysty widok zbudowany z bieżących
 * wartości formularza. Używana w modalu podglądu na żywo. Emoji kategorii jako
 * obraz, cena „gotowe do odbioru" jako główna, zbiór samodzielny jako alternatywa.
 */
export const OfferPreviewCard = ({
  values,
  categories,
  units,
  farmName,
}: {
  values: OfferInput;
  categories: Category[];
  units: Unit[];
  farmName: string | null;
}) => {
  const { t } = useTranslation();
  const category = categories.find((c) => c.id === values.categoryId) ?? null;
  const unit = units.find((u) => u.id === values.unitId) ?? null;
  const unitLabel = unit?.name ?? '';

  const crate = values.pickupCrate ? fmtPrice(values.priceCrate) : null;
  const self = values.pickupSelfHarvest ? fmtPrice(values.priceSelfHarvest) : null;
  // Główna cena: odbiór gotowy, a jeśli go brak — zbiór samodzielny.
  const main = crate ?? self;
  const mainIsCrate = crate != null;
  const alt = mainIsCrate ? self : null;

  return (
    <article className={classes.pcard}>
      <div className={classes.pcardImg}>
        <span>{category?.icon ?? '🧺'}</span>
        <span className={`${classes.pill} ${classes.pillTomato} ${classes.pcardFlag}`}>
          ● {t('offers.form.preview.available')}
        </span>
      </div>
      <div className={classes.pcardBody}>
        <div className={classes.pcardTags}>
          {category && (
            <span className={`${classes.pill} ${classes.pillMoss}`}>
              {category.icon} {category.name}
            </span>
          )}
        </div>

        <h3 className={classes.pcardTitle}>
          {values.title.trim() || t('offers.form.preview.untitled')}
        </h3>
        {farmName && <p className={classes.pcardBy}>{farmName}</p>}

        {main ? (
          <div className={classes.pcardPrice}>
            <strong>{main} zł</strong>
            <span>
              {unitLabel ? `${unitLabel} · ` : ''}
              {mainIsCrate
                ? t('offers.form.preview.inCrates')
                : t('offers.form.preview.selfHarvest')}
            </span>
          </div>
        ) : (
          <p className={classes.pcardBy}>{t('offers.form.preview.noPrice')}</p>
        )}
        {alt && (
          <p className={classes.pcardAlt}>
            {t('offers.form.preview.selfHarvestAlt', { price: alt, unit: unitLabel })}
          </p>
        )}

        <Button color="forest.9" radius="md" fullWidth disabled>
          {t('offers.form.preview.reserve')}
        </Button>
      </div>
    </article>
  );
};
