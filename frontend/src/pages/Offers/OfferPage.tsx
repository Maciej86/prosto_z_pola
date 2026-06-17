import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Alert, Anchor, Center, Loader, SimpleGrid, Stack, Text } from '@mantine/core';
import { useOffer } from './useOffer';
import { useReserve } from './useReserve';
import { ReserveModal } from './ReserveModal';
import { OfferGallery } from './detail/OfferGallery';
import { OfferTitle } from './detail/OfferTitle';
import { OfferPickup } from './detail/OfferPickup';
import { OfferDescription } from './detail/OfferDescription';
import { OfferLocation } from './detail/OfferLocation';
import { SellerCard } from './detail/SellerCard';
import { SellerProfileModal } from './detail/SellerProfileModal';
import { ReviewsModal } from './detail/ReviewsModal';
import { MessageModal } from './MessageModal';
import { useStartMessage } from './useStartMessage';
import { AuthRequiredModal } from '../../components/AuthRequiredModal/AuthRequiredModal';

// Widok pojedynczej oferty (/oferta/:id) — prezentacja; logika w useOffer/useReserve.
export const OfferPage = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const { offer, loading, notFound } = useOffer(Number(id));
  const reserve = useReserve();
  // Hooków nie wolno wołać warunkowo — offer.id może jeszcze nie istnieć (loading/notFound),
  // więc podajemy bezpieczny fallback 0; modal i tak otwiera się dopiero po renderze oferty.
  const message = useStartMessage(offer?.id ?? 0);
  const [profileOpen, setProfileOpen] = useState(false);
  const [reviewsOpen, setReviewsOpen] = useState(false);

  if (loading) {
    return (
      <Center py="xl">
        <Loader color="forest" />
      </Center>
    );
  }

  if (notFound || !offer) {
    return (
      <Stack align="center" gap="md" py="xl">
        <Alert color="honey" variant="light">
          {t('offer.notFound')}
        </Alert>
        <Anchor component={Link} to="/">
          {t('offer.backToCatalog')}
        </Anchor>
      </Stack>
    );
  }

  const place = offer.address ?? offer.seller.locAddress;

  return (
    <>
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl">
        <OfferGallery key={offer.id} photos={offer.photos} fallbackIcon={offer.categoryIcon} />
        <Stack gap="md">
          <div>
            <OfferTitle title={offer.title} />
            <Text c="#6f8c5a" fw={600} mt={4}>
              {t('offer.by')} {offer.farmName}
              {place ? ` · ${place}` : ''}
            </Text>
          </div>
          <OfferPickup offer={offer} onReserve={() => reserve.open(offer)} />
        </Stack>
      </SimpleGrid>

      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl" mt="xl">
        <OfferDescription offer={offer} />
        <OfferLocation offer={offer} />
      </SimpleGrid>

      <Stack mt="xl">
        <SellerCard
          seller={offer.seller}
          onViewProfile={() => setProfileOpen(true)}
          onMessage={message.open}
        />
      </Stack>

      <SellerProfileModal
        seller={offer.seller}
        opened={profileOpen}
        onClose={() => setProfileOpen(false)}
        onReadReviews={() => setReviewsOpen(true)}
      />

      <ReviewsModal
        offerId={offer.id}
        sellerName={offer.seller.farmName ?? offer.seller.displayName}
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
        recipientName={offer.seller.farmName ?? offer.seller.displayName}
        body={message.body}
        setBody={message.setBody}
        submitting={message.submitting}
        canSubmit={message.canSubmit}
        onClose={message.close}
        onSubmit={() => void message.submit()}
      />

      <AuthRequiredModal opened={reserve.authGate.opened} onClose={reserve.authGate.close} />
      <AuthRequiredModal opened={message.authGate.opened} onClose={message.authGate.close} />
    </>
  );
};
