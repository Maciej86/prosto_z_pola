import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, Anchor, Center, Loader, SegmentedControl, Stack } from '@mantine/core';
import { MapPin } from 'lucide-react';
import { useFarmer } from './useFarmer';
import { useFarmerMessage } from './useFarmerMessage';
import { useFarmerSearch } from './useFarmerSearch';
import { FarmerSidebar } from './FarmerSidebar';
import { EventCard } from '../../components/EventCard/EventCard';
import { parseFarmerId, buildFarmerPath } from './slug';
import { useReserve } from '../Offers/useReserve';
import { ReserveModal } from '../Offers/ReserveModal';
import { MessageModal } from '../Offers/MessageModal';
import { HeroSearchBar } from '../Offers/HeroSearchBar';
import { ReviewsModal } from '../Offers/detail/ReviewsModal';
import { getPublicFarmerReviews } from '../../api/offers';
import { OfferCard } from '../../components/OfferCard/OfferCard';
import { LoadMoreButton } from '../../components/LoadMoreButton/LoadMoreButton';
import { AuthRequiredModal } from '../../components/AuthRequiredModal/AuthRequiredModal';
import classes from '../Offers/OffersPage.module.css';

/** Strona gospodarstwa (/gospodarstwo/:slugId) — widok; logika w useFarmer/useFarmerMessage. */
export const FarmerPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { slugId } = useParams();
  const id = parseFarmerId(slugId ?? '') ?? 0;
  const { farmer, loadingFarmer, notFound, sort, setSort, items, loading, loadingMore, error, hasMore, loadMore, events } =
    useFarmer(id);
  const message = useFarmerMessage(id);
  const reserve = useReserve();
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [tab, setTab] = useState<'offers' | 'events'>('offers');
  const search = useFarmerSearch(tab === 'events' ? '/wydarzenia' : '/');

  // Stabilny fetch opinii — inaczej nowa referencja przy każdym renderze resetowałaby
  // listę w usePaginatedList (fetchPage jest jego zależnością) do strony 1.
  const fetchReviews = useCallback((c?: string) => getPublicFarmerReviews(id, c), [id]);

  // Slug kanoniczny — jeśli ktoś wszedł ze złym/pustym slugiem, podmień URL (bez reloadu).
  // W useEffect, żeby nie wywołać nawigacji podczas renderowania (błąd React).
  useEffect(() => {
    if (farmer && slugId && slugId !== buildFarmerPath(id, farmer.farmName).split('/').pop()) {
      navigate(buildFarmerPath(id, farmer.farmName), { replace: true });
    }
  }, [farmer, slugId, id, navigate]);

  if (loadingFarmer) {
    return <Center py="xl"><Loader color="forest" /></Center>;
  }
  if (notFound || !farmer) {
    return (
      <Stack align="center" gap="md" py="xl">
        <Alert color="honey" variant="light">{t('farmer.notFound')}</Alert>
        <Anchor component={Link} to="/">{t('farmer.backToCatalog')}</Anchor>
      </Stack>
    );
  }

  const sortOptions = ['newest', 'cheapest'] as const;

  return (
    <>
      <section className={classes.hero}>
        <span className={classes.blob} aria-hidden />
        <div className={classes.heroInner}>
          <p className={classes.eyebrow}>{t('farmer.hero.eyebrow')}</p>
          <h1 className={classes.title}>
            <Trans
              i18nKey="farmer.hero.titleHtml"
              components={{ em: <em /> }}
              values={{ farm: farmer.farmName ?? farmer.displayName }}
            />
          </h1>
          <HeroSearchBar
            initialQ=""
            initialLoc=""
            resolving={search.resolving}
            suggestions={search.suggestions}
            suggLoading={search.suggLoading}
            onSubmit={search.submit}
            onLocInput={search.suggest}
            onSelectPlace={search.selectPlace}
            onClearQuery={search.clearQuery}
            onClearLocation={search.clearLocation}
          />

          <div className={classes.heroMeta}>
            <button type="button" className={classes.gpsBtn} onClick={search.setFromGps}>
              <MapPin size={14} /> {t('browse.hero.useMyLocation')}
            </button>
            <p className={classes.searchHint}>{t('browse.hero.locationHint')}</p>
          </div>
        </div>
      </section>

      <div className={classes.browse}>
        <aside className={classes.aside}>
          <FarmerSidebar farmer={farmer} onMessage={message.open} onReadReviews={() => setReviewsOpen(true)} />
        </aside>

        <section>
          <div className={classes.resultsBar}>
            <p className={classes.resultsCount}>
              <strong>{tab === 'offers' ? items.length : events.items.length}</strong>{' '}
              {t(tab === 'offers' ? 'farmer.results.countSuffix' : 'farmer.results.eventsCountSuffix')}
            </p>
            <div className={classes.resultsTools}>
              <SegmentedControl
                size="sm"
                color="forest"
                value={tab}
                onChange={(v) => setTab(v === 'events' ? 'events' : 'offers')}
                data={[
                  { value: 'offers', label: t('farmer.tabs.offers') },
                  { value: 'events', label: t('farmer.tabs.events') },
                ]}
              />
              {tab === 'offers' && (
                <select
                  className={classes.select}
                  value={sort}
                  onChange={(e) => setSort(e.currentTarget.value === 'cheapest' ? 'cheapest' : 'newest')}
                >
                  {sortOptions.map((s) => (
                    <option key={s} value={s}>{t(`farmer.results.sort.${s}` as never)}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {tab === 'offers' ? (
            <>
              {loading && <Center py="xl"><Loader color="forest" /></Center>}
              {!loading && error && <Alert color="tomato" variant="light">{t('browse.error')}</Alert>}
              {!loading && !error && items.length === 0 && (
                <Alert color="honey" variant="light">{t('farmer.empty')}</Alert>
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
              <LoadMoreButton hasMore={hasMore} loading={loadingMore} onClick={loadMore} label={t('browse.loadMore')} />
            </>
          ) : (
            <>
              {events.loading && <Center py="xl"><Loader color="forest" /></Center>}
              {!events.loading && events.error && <Alert color="tomato" variant="light">{t('browse.error')}</Alert>}
              {!events.loading && !events.error && events.items.length === 0 && (
                <Alert color="honey" variant="light">{t('farmer.emptyEvents')}</Alert>
              )}
              {!events.loading && !events.error && events.items.length > 0 && (
                <div className={classes.cards}>
                  {events.items.map((ev) => (
                    <EventCard key={ev.id} event={ev} />
                  ))}
                </div>
              )}
              <LoadMoreButton
                hasMore={events.hasMore}
                loading={events.loadingMore}
                onClick={events.loadMore}
                label={t('browse.loadMore')}
              />
            </>
          )}
        </section>
      </div>

      <ReviewsModal
        fetchPage={fetchReviews}
        sellerName={farmer.farmName ?? farmer.displayName}
        opened={reviewsOpen}
        onClose={() => setReviewsOpen(false)}
      />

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

      <MessageModal
        opened={message.opened}
        recipientName={farmer.farmName ?? farmer.displayName}
        body={message.body}
        setBody={message.setBody}
        submitting={message.submitting}
        canSubmit={message.canSubmit}
        onClose={message.close}
        onSubmit={() => void message.submit()}
        hint={t('farmer.messageHint', { name: farmer.farmName ?? farmer.displayName })}
      />

      <AuthRequiredModal opened={reserve.authGate.opened} onClose={reserve.authGate.close} />
      <AuthRequiredModal opened={message.authGate.opened} onClose={message.authGate.close} />
    </>
  );
};
