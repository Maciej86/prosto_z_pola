import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, Center, Drawer, Loader } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { MapPin, SlidersHorizontal } from 'lucide-react';
import { useCatalog } from './useCatalog';
import { useCategories } from './useCategories';
import { useGeoPoint } from './useGeoPoint';
import { useReserve } from './useReserve';
import { HeroSearchBar } from './HeroSearchBar';
import { OffersFilters } from './OffersFilters';
import { fromApplied } from './filterDraft';
import { ReserveModal } from './ReserveModal';
import { AuthRequiredModal } from '../../components/AuthRequiredModal/AuthRequiredModal';
import { OfferCard } from '../../components/OfferCard';
import { LoadMoreButton } from '../../components/LoadMoreButton';
import classes from './OffersPage.module.css';

// Widok publicznego katalogu (strona główna) — tylko prezentacja. Logika w hookach:
// useCatalog (lista + URL), useGeoPoint (punkt odniesienia), useReserve (rezerwacja).
export const OffersPage = () => {
  const { t } = useTranslation();
  const { applied, items, loading, loadingMore, error, hasMore, loadMore, apply } = useCatalog();
  const geo = useGeoPoint(applied, apply);
  const reserve = useReserve();
  const [drawerOpen, drawer] = useDisclosure(false);
  const { categories, loading: catsLoading } = useCategories();

  // Stan roboczy filtrów — JEDEN, współdzielony przez panel desktop i mobilną szufladę
  // (inaczej zaznaczenia w jednym nie były widoczne w drugim). Wzorzec „derived state":
  // re-synchronizujemy z `applied` (URL) przy każdej jego zmianie, bez efektu.
  const [prevApplied, setPrevApplied] = useState(applied);
  const [pending, setPending] = useState(() => fromApplied(applied));
  if (prevApplied !== applied) {
    setPrevApplied(applied);
    setPending(fromApplied(applied));
  }

  // Zatwierdzenie hero: ustaw frazę; geokoduj miejscowość tylko gdy faktycznie się zmieniła
  // (inaczej sama zmiana frazy wywołałaby zbędne drugie pobranie i przelot przez stary punkt).
  const submitHero = (qVal: string, locVal: string) => {
    apply({ q: qVal || null });
    // submitText sam pomija brak zmiany i obsługuje puste pole (→ czyści miejscowość).
    void geo.submitText(locVal);
  };

  const applyFilters = () => {
    apply({
      cat: pending.cats.length ? pending.cats.join(',') : null,
      pickup:
        [pending.pickupCrate && 'crate', pending.pickupSelfHarvest && 'self']
          .filter(Boolean)
          .join(',') || null,
      km: pending.km ? String(pending.km) : null,
    });
    drawer.close();
  };

  const clearFilters = () => apply({ cat: null, pickup: null, km: null });

  const sortOptions = ['nearest', 'cheapest', 'newest'] as const;

  // Czy zawężamy wyniki jakimkolwiek filtrem? Decyduje o treści pustego stanu
  // (inny komunikat dla „pusty katalog" vs „nic nie pasuje do filtrów").
  const isFiltered =
    !!applied.q ||
    applied.cats.length > 0 ||
    applied.pickupCrate ||
    applied.pickupSelfHarvest ||
    applied.km !== null;

  return (
    <>
      {/* HERO + wyszukiwarka */}
      <section className={classes.hero}>
        <span className={classes.blob} aria-hidden />
        <div className={classes.heroInner}>
          <p className={classes.eyebrow}>{t('browse.hero.eyebrow')}</p>
          <h1 className={classes.title}>
            <Trans i18nKey="browse.hero.titleHtml" components={{ em: <em /> }} />
          </h1>

          <HeroSearchBar
            key={`${applied.q}\0${applied.loc}`}
            initialQ={applied.q}
            initialLoc={applied.loc}
            resolving={geo.resolving}
            suggestions={geo.suggestions}
            suggLoading={geo.suggLoading}
            onSubmit={submitHero}
            onLocInput={geo.suggest}
            onSelectPlace={geo.selectPlace}
            onClearQuery={() => apply({ q: null })}
            onClearLocation={() => geo.clearLocation()}
          />

          <div className={classes.heroMeta}>
            <button type="button" className={classes.gpsBtn} onClick={geo.setFromGps}>
              <MapPin size={14} /> {t('browse.hero.useMyLocation')}
            </button>
            <p className={classes.searchHint}>{t('browse.hero.locationHint')}</p>
          </div>
        </div>
      </section>

      {/* Filtry + wyniki */}
      <div className={classes.browse}>
        <aside className={classes.aside}>
          <OffersFilters
            categories={categories}
            pending={pending}
            setPending={setPending}
            hasPoint={applied.point !== null}
            categoriesLoading={catsLoading}
            applying={loading}
            onApply={applyFilters}
            onClear={clearFilters}
          />
        </aside>

        <section>
          <div className={classes.resultsBar}>
            <p className={classes.resultsCount}>
              <strong>{items.length}</strong> {t('browse.results.countSuffix')}
            </p>
            <div className={classes.resultsTools}>
              <button type="button" className={classes.filtersOpenBtn} onClick={drawer.open}>
                <SlidersHorizontal size={16} />
                {t('browse.filters.open')}
              </button>
              <select
                className={classes.select}
                value={applied.sort}
                onChange={(e) => apply({ sort: e.currentTarget.value === 'newest' ? null : e.currentTarget.value })}
              >
                {sortOptions.map((s) => (
                  <option key={s} value={s} disabled={s === 'nearest' && applied.point === null}>
                    {t(`browse.results.sort.${s}` as never)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading && (
            <Center py="xl">
              <Loader color="forest" />
            </Center>
          )}

          {!loading && error && (
            <Alert color="tomato" variant="light">
              {t('browse.error')}
            </Alert>
          )}

          {!loading && !error && items.length === 0 && (
            <Alert color="honey" variant="light">
              {t(isFiltered ? 'browse.emptyFiltered' : 'browse.empty')}
            </Alert>
          )}

          {!loading && !error && items.length > 0 && (
            <div className={classes.cards}>
              {items.map((offer) => (
                <OfferCard
                  key={offer.id}
                  favType="offer"
                  favId={offer.id}
                  to={`/oferta/${offer.id}`}
                  onReserve={() => reserve.open(offer)}
                  data={{
                    title: offer.title,
                    categoryIcon: offer.categoryIcon,
                    categoryName: offer.categoryName,
                    unitName: offer.unitName,
                    packageUnit: offer.packageUnit,
                    packageAmount: offer.packageAmount,
                    pickupCrate: offer.pickupCrate,
                    priceCrate: offer.priceCrate,
                    pickupSelfHarvest: offer.pickupSelfHarvest,
                    priceSelfHarvest: offer.priceSelfHarvest,
                    farmName: offer.farmName,
                    photos: offer.photos,
                    description: offer.description,
                  }}
                />
              ))}
            </div>
          )}

          <LoadMoreButton
            hasMore={hasMore}
            loading={loadingMore}
            onClick={loadMore}
            label={t('browse.loadMore')}
          />
        </section>
      </div>

      {/* Szuflada filtrów na mobile */}
      <Drawer
        opened={drawerOpen}
        onClose={drawer.close}
        position="right"
        size="280px"
        title={t('browse.filters.title')}
        radius={0}
      >
        <OffersFilters
          categories={categories}
          pending={pending}
          setPending={setPending}
          hasPoint={applied.point !== null}
          categoriesLoading={catsLoading}
          applying={loading}
          bare
          onApply={applyFilters}
          onClear={clearFilters}
        />
      </Drawer>

      <ReserveModal
        offer={reserve.offer}
        methods={reserve.methods}
        crate={reserve.crate}
        self={reserve.self}
        canSubmit={reserve.canSubmit}
        submitting={reserve.submitting}
        onClose={reserve.close}
        onSubmit={() => void reserve.submit()}
      />

      <AuthRequiredModal opened={reserve.authGate.opened} onClose={reserve.authGate.close} />
    </>
  );
};
