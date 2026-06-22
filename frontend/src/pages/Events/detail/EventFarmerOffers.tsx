import { useTranslation } from 'react-i18next';
import { Stack, Title } from '@mantine/core';
import { OfferCard } from '../../../components/OfferCard/OfferCard';
import { SectionLabel } from '../../../components/SectionCard/SectionCard';
import { useEventFarmerOffers } from '../useEventFarmerOffers';
import cardsClasses from '../../Offers/OffersPage.module.css';

/** Aktywne oferty organizatora (teaser z linkiem na /oferta/:id). Znika, gdy brak ofert. */
export const EventFarmerOffers = ({ organizerId }: { organizerId: number }) => {
  const { t } = useTranslation();
  const { offers, loading } = useEventFarmerOffers(organizerId);
  if (loading || offers.length === 0) return null;

  return (
    <Stack gap="md">
      <div>
        <SectionLabel c="tomato.7">{t('eventDetail.offersEyebrow')}</SectionLabel>
        <Title order={2} c="forest.9" fz="2.2rem">{t('eventDetail.sections.offers')}</Title>
      </div>
      <div className={cardsClasses.cards}>
        {offers.map((offer) => (
          <OfferCard
            key={offer.id}
            favType="offer"
            favId={offer.id}
            to={`/oferta/${offer.id}`}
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
    </Stack>
  );
};
