import { useTranslation } from 'react-i18next';
import { Button, Stack } from '@mantine/core';
import { OfferPricing } from './OfferPricing';
import type { PublicOfferDetail } from '../../../types/models';

/** Sekcja ceny + odbioru + CTA „Zarezerwuj odbiór" (otwiera ReserveModal w rodzicu). */
export const OfferPickup = ({
  offer,
  onReserve,
}: {
  offer: PublicOfferDetail;
  onReserve: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Stack gap="md">
      <OfferPricing offer={offer} />
      <Button
        color="tomato"
        radius="xl"
        size="md"
        onClick={onReserve}
        styles={{ root: { height: 'auto', paddingTop: 16, paddingBottom: 16 } }}
      >
        {t('offer.reserve')} →
      </Button>
    </Stack>
  );
};
