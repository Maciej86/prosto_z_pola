import { useTranslation } from 'react-i18next';
import { Alert, Button, Center, Divider, Loader } from '@mantine/core';
import { X } from 'lucide-react';
import { useFavoritesPage } from './useFavoritesPage';
import { useFavorites } from '../../hooks/useFavorites';
import { useReserve } from '../Offers/useReserve';
import { ReserveModal } from '../Offers/ReserveModal';
import { AuthRequiredModal } from '../../components/AuthRequiredModal/AuthRequiredModal';
import { OfferCard } from '../../components/OfferCard';
import { EventCard } from '../../components/EventCard/EventCard';
import { eventStatus } from '../Account/events/eventStatus';
import type { FavoriteOffer, MyEvent } from '../../types/models';
import classes from './FavoritesPage.module.css';

/** Nakładka blokująca kartę + przycisk usunięcia z ulubionych. */
const Locked = ({ label, onRemove, children }: {
  label: string;
  onRemove: () => void;
  children: React.ReactNode;
}) => {
  const { t } = useTranslation();
  return (
    <div className={classes.locked}>
      {/* aria-hidden + inert + pointerEvents: karta pod spodem jest tylko wizualna, bez fokusowalnych elementów. */}
      <div aria-hidden inert style={{ pointerEvents: 'none' }}>{children}</div>
      <div className={classes.lockedOverlay}>
        <span className={classes.lockedLabel}>{label}</span>
        <Button size="xs" color="honey" variant="white" leftSection={<X size={14} />} onClick={onRemove}>
          {t('favorites.overlay.remove')}
        </Button>
      </div>
    </div>
  );
};

/** Kafelek w miejsce twardo usuniętego wpisu. */
const DeletedTile = ({ label, onRemove }: { label: string; onRemove: () => void }) => {
  const { t } = useTranslation();
  return (
    <div className={classes.deletedTile}>
      <span>{label}</span>
      <Button size="xs" variant="subtle" color="forest" leftSection={<X size={14} />} onClick={onRemove}>
        {t('favorites.deleted.dismiss')}
      </Button>
    </div>
  );
};

// Widok strony „Ulubione" — tylko prezentacja; logika w useFavoritesPage / useFavorites.
export const FavoritesPage = () => {
  const { t } = useTranslation();
  const { offers, events, deletedOfferIds, deletedEventIds, loading, error } = useFavoritesPage();
  const { remove } = useFavorites();
  // Ten sam przepływ rezerwacji co w katalogu: zalogowany → modal rezerwacji,
  // anonim → modal „zaloguj się" (useReserve.open przechodzi przez bramkę auth).
  const reserve = useReserve();

  const offerLabel = (o: FavoriteOffer): string | null =>
    o.status === 'active' ? null : t('favorites.overlay.offerWithdrawn');

  const eventLabel = (e: MyEvent): string | null => {
    if (e.hidden) return t('favorites.overlay.eventHidden');
    if (eventStatus(e.startsAt, e.endsAt) === 'ended') return t('favorites.overlay.eventEnded');
    return null;
  };

  const nothing =
    offers.length === 0 && events.length === 0 &&
    deletedOfferIds.length === 0 && deletedEventIds.length === 0;

  if (loading) {
    return <Center py="xl"><Loader color="forest" /></Center>;
  }

  return (
    <>
      <h1 className={classes.pageTitle}>{t('favorites.title')}</h1>
      <p style={{ color: '#6f8c5a', marginTop: '0.4rem', marginBottom: '1.6rem' }}>{t('favorites.intro')}</p>

      {error && <Alert color="tomato" variant="light">{t('favorites.error')}</Alert>}

      {!error && nothing && (
        <Alert color="honey" variant="light">{t('favorites.empty')}</Alert>
      )}

      {!error && !nothing && (
        <>
          {(offers.length > 0 || deletedOfferIds.length > 0) && (
            <section>
              <h2 className={classes.sectionTitle}>{t('favorites.sections.offers')}</h2>
              <div className={classes.cards}>
                {offers.map((o) => {
                  const label = offerLabel(o);
                  const card = (
                    <OfferCard
                      to={`/oferta/${o.id}`}
                      favType="offer"
                      favId={o.id}
                      // Tylko dostępna oferta (brak nakładki) ma aktywną rezerwację;
                      // wycofana zostaje dekoracyjna (przycisk wyłączony).
                      onReserve={label ? undefined : () => reserve.open(o)}
                      data={{
                        title: o.title,
                        categoryIcon: o.categoryIcon,
                        categoryName: o.categoryName,
                        unitName: o.unitName,
                        packageUnit: o.packageUnit,
                        packageAmount: o.packageAmount,
                        pickupCrate: o.pickupCrate,
                        priceCrate: o.priceCrate,
                        pickupSelfHarvest: o.pickupSelfHarvest,
                        priceSelfHarvest: o.priceSelfHarvest,
                        farmName: o.farmName,
                        photos: o.photos,
                        description: o.description,
                      }}
                    />
                  );
                  return label ? (
                    <Locked key={o.id} label={label} onRemove={() => remove('offer', o.id)}>
                      {card}
                    </Locked>
                  ) : (
                    <div key={o.id}>{card}</div>
                  );
                })}
                {deletedOfferIds.map((id) => (
                  <DeletedTile
                    key={`del-${id}`}
                    label={t('favorites.deleted.offer')}
                    onRemove={() => remove('offer', id)}
                  />
                ))}
              </div>
            </section>
          )}

          {(offers.length > 0 || deletedOfferIds.length > 0) &&
            (events.length > 0 || deletedEventIds.length > 0) && <Divider my="xl" />}

          {(events.length > 0 || deletedEventIds.length > 0) && (
            <section>
              <h2 className={classes.sectionTitle}>{t('favorites.sections.events')}</h2>
              <div className={classes.cards}>
                {events.map((e) => {
                  const label = eventLabel(e);
                  return label ? (
                    <Locked key={e.id} label={label} onRemove={() => remove('event', e.id)}>
                      <EventCard event={e} showOrganizer />
                    </Locked>
                  ) : (
                    <div key={e.id}><EventCard event={e} showOrganizer /></div>
                  );
                })}
                {deletedEventIds.map((id) => (
                  <DeletedTile
                    key={`del-${id}`}
                    label={t('favorites.deleted.event')}
                    onRemove={() => remove('event', id)}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}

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
