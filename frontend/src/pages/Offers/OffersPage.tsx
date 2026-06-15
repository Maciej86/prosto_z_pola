import { Trans, useTranslation } from 'react-i18next';
import { Alert, Button, Center, Drawer, Loader } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { SlidersHorizontal } from 'lucide-react';
import { useOffers } from './useOffers';
import { useReserve } from './useReserve';
import { OffersFilters } from './OffersFilters';
import { ReserveModal } from './ReserveModal';
import { OfferCard } from '../../components/OfferCard';
import classes from './OffersPage.module.css';

// Widok publicznego katalogu ofert (strona główna) — tylko prezentacja.
// Cała logika (pobieranie ofert i kategorii, stany) siedzi w useOffers().
export const OffersPage = () => {
  const { t } = useTranslation();
  const { offers, categories, loading, error } = useOffers();
  const reserve = useReserve();
  const [drawerOpen, drawer] = useDisclosure(false);

  return (
    <>
      {/* HERO + wyszukiwarka (na razie sam wygląd, bez logiki) */}
      <section className={classes.hero}>
        <span className={classes.blob} aria-hidden />
        <div className={classes.heroInner}>
          <p className={classes.eyebrow}>{t('browse.hero.eyebrow')}</p>
          <h1 className={classes.title}>
            <Trans i18nKey="browse.hero.titleHtml" components={{ em: <em /> }} />
          </h1>

          <form className={classes.searchbar} onSubmit={(e) => e.preventDefault()}>
            <div className={classes.searchField}>
              <span className={classes.ico}>🔍</span>
              <input type="text" placeholder={t('browse.hero.searchPlaceholder')} />
            </div>
            <div className={classes.searchSep} />
            <div className={`${classes.searchField} ${classes.searchFieldLoc}`}>
              <span className={classes.ico}>📍</span>
              <input type="text" placeholder={t('browse.hero.locationPlaceholder')} />
            </div>
            <Button type="submit" color="tomato" radius="xl" className={classes.searchBtn}>
              {t('browse.hero.searchCta')}
            </Button>
          </form>
        </div>
      </section>

      {/* Filtry + wyniki */}
      <div className={classes.browse}>
        <aside className={classes.aside}>
          <OffersFilters categories={categories} />
        </aside>

        <section>
          <div className={classes.resultsBar}>
            <p className={classes.resultsCount}>
              <strong>{offers.length}</strong> {t('browse.results.countSuffix')}
            </p>
            <div className={classes.resultsTools}>
              <button type="button" className={classes.filtersOpenBtn} onClick={drawer.open}>
                <SlidersHorizontal size={16} />
                {t('browse.filters.open')}
              </button>
              <select className={classes.select} defaultValue="newest">
                <option value="nearest">{t('browse.results.sort.nearest')}</option>
                <option value="cheapest">{t('browse.results.sort.cheapest')}</option>
                <option value="newest">{t('browse.results.sort.newest')}</option>
                <option value="topRated">{t('browse.results.sort.topRated')}</option>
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

          {!loading && !error && offers.length === 0 && (
            <Alert color="honey" variant="light">
              {t('browse.empty')}
            </Alert>
          )}

          {!loading && !error && offers.length > 0 && (
            <div className={classes.cards}>
              {offers.map((offer) => (
                <OfferCard
                  key={offer.id}
                  to={`/oferta/${offer.id}`}
                  onReserve={() => reserve.open(offer)}
                  data={{
                    title: offer.title,
                    categoryIcon: offer.categoryIcon,
                    categoryName: offer.categoryName,
                    unitName: offer.unitName,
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
        </section>
      </div>

      {/* Szuflada filtrów na mobile (wysuwa się z prawej) */}
      <Drawer
        opened={drawerOpen}
        onClose={drawer.close}
        position="right"
        size="280px"
        title={t('browse.filters.title')}
        radius={0}
      >
        <OffersFilters categories={categories} bare />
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
    </>
  );
};
