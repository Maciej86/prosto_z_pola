import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Skeleton } from '@mantine/core';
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
      {/* Stały kadr 3:2, zdjęcie wykadrowane do środka (cover) — spójny rozmiar. */}
      <img
        src={src}
        alt=""
        className={classes.pcardImgCover}
        style={{ opacity: loaded ? 1 : 0 }}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
      />
    </>
  );
};

/**
 * Opis oferty w podglądzie: domyślnie zaciśnięty do 3 linii, z przyciskiem „pokaż więcej"
 * pojawiającym się TYLKO, gdy treść faktycznie wykracza poza 3 linie. Rozwijanie animujemy
 * przez `max-height`: zwinięty = 3 linie, rozwinięty = zmierzona pełna wysokość (scrollHeight).
 * `html` jest sanityzowanym HTML-em (lista) lub treścią z edytora autora (formularz).
 */
// Zwinięta wysokość = 3 linie przy line-height 1.55 (3 × 1.55em względem font-size opisu).
const COLLAPSED_MAX_H = '4.65em';

const PreviewDescription = ({ html }: { html: string }) => {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const [maxH, setMaxH] = useState<string>(COLLAPSED_MAX_H);

  // scrollHeight ignoruje max-height/overflow → daje pełną wysokość treści mimo zwinięcia.
  useEffect(() => {
    const el = ref.current;
    if (el) setOverflowing(el.scrollHeight > el.clientHeight + 1);
  }, [html]);

  const toggle = () => {
    const el = ref.current;
    if (!el) return;
    if (expanded) {
      setMaxH(COLLAPSED_MAX_H);
      setExpanded(false);
    } else {
      setMaxH(`${el.scrollHeight}px`); // konkretna wysokość docelowa → płynna animacja
      setExpanded(true);
    }
  };

  return (
    <div>
      <div className={classes.pcardDescWrap}>
        <div
          ref={ref}
          // Opis sanityzowany na zapisie (backend) / własna treść autora (formularz) — render HTML bezpieczny.
          className={`${classes.pcardDesc} ${classes.pcardDescAnim}`}
          style={{ maxHeight: maxH }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {/* Mgła na ostatniej linii — tylko gdy jest co rozwijać; gaśnie po rozwinięciu. */}
        {overflowing && (
          <div
            aria-hidden
            className={`${classes.pcardDescFade} ${expanded ? classes.pcardDescFadeHidden : ''}`}
          />
        )}
      </div>
      {(overflowing || expanded) && (
        <button type="button" className={classes.pcardMore} onClick={toggle}>
          {t(expanded ? 'offers.form.preview.showLess' : 'offers.form.preview.showMore')}
        </button>
      )}
    </div>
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
  description?: string | null;
}

/** Czy HTML opisu zawiera realny tekst (po usunięciu tagów) — pusty edytor daje np. `<p></p>`. */
const hasText = (html?: string | null): boolean =>
  !!html && html.replace(/<[^>]*>/g, '').trim().length > 0;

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

        {hasText(data.description) && <PreviewDescription html={data.description!} />}

        <Button color="forest.9" radius="md" fullWidth disabled>
          {t('offers.form.preview.reserve')}
        </Button>
      </div>
    </article>
  );
};
