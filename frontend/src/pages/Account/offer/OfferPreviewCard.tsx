import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Image, Skeleton } from '@mantine/core';
import { assetUrl } from '../../../api/uploads';
import classes from './OfferForm.module.css';

/**
 * Zdjęcie główne w podglądzie. Wiemy, że zdjęcie istnieje, więc do czasu jego
 * dociągnięcia z serwera pokazujemy skeleton (animacja ładowania) zamiast pustego
 * kadru; obrazek pojawia się płynnie po `onLoad`. `key={src}` (w miejscu użycia)
 * resetuje stan, gdy rolnik zmieni zdjęcie główne.
 */
const PreviewPhoto = ({ src }: { src: string }) => {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {!loaded && <Skeleton pos="absolute" inset={0} radius={0} />}
      <Image
        src={src}
        w="100%"
        h="100%"
        fit="cover"
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        style={{ opacity: loaded ? 1 : 0, transition: 'opacity 150ms ease' }}
      />
    </>
  );
};

/** Gotowe (rozwiązane) dane do karty podglądu — wspólne dla formularza i listy. */
export interface OfferPreviewData {
  title: string;
  categoryIcon: string | null;
  categoryName: string | null;
  unitName: string;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  farmName: string | null;
  mainPhoto?: string | null;
}

/** Cena sformatowana po polsku (2,40). null/0 → null. */
const fmtPrice = (v: number | null): string | null =>
  v == null || v <= 0 ? null : v.toFixed(2).replace('.', ',');

/**
 * Karta oferty „tak, jak zobaczy ją klient". Przyjmuje już rozwiązane dane
 * (`OfferPreviewData`), więc działa zarówno w formularzu (z bieżących wartości),
 * jak i na liście ofert (z pozycji listy) — bez dodatkowych zapytań. Cena „gotowe
 * do odbioru" jest główna, zbiór samodzielny jako alternatywa.
 */
export const OfferPreviewCard = ({ data }: { data: OfferPreviewData }) => {
  const { t } = useTranslation();
  const unitLabel = data.unitName;

  const crate = data.pickupCrate ? fmtPrice(data.priceCrate) : null;
  const self = data.pickupSelfHarvest ? fmtPrice(data.priceSelfHarvest) : null;
  // Główna cena: odbiór gotowy, a jeśli go brak — zbiór samodzielny.
  const main = crate ?? self;
  const mainIsCrate = crate != null;
  const alt = mainIsCrate ? self : null;

  return (
    <article className={classes.pcard}>
      <div className={classes.pcardImg}>
        {data.mainPhoto ? (
          <PreviewPhoto key={data.mainPhoto} src={assetUrl(data.mainPhoto)} />
        ) : (
          <span>{data.categoryIcon ?? '🧺'}</span>
        )}
      </div>
      <div className={classes.pcardBody}>
        <div className={classes.pcardTags}>
          {data.categoryName && (
            <span className={`${classes.pill} ${classes.pillMoss}`}>
              {data.categoryIcon} {data.categoryName}
            </span>
          )}
        </div>

        <h3 className={classes.pcardTitle}>
          {data.title.trim() || t('offers.form.preview.untitled')}
        </h3>
        {data.farmName && <p className={classes.pcardBy}>{data.farmName}</p>}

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
