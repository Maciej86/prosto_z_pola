import { useTranslation } from 'react-i18next';
import { LocationSection } from '../../../components/LocationSection/LocationSection';
import type { PublicOfferDetail } from '../../../types/models';

/** „Gdzie odebrać" — uniwersalny boks lokalizacji z danymi oferty. */
export const OfferLocation = ({ offer }: { offer: PublicOfferDetail }) => {
  const { t } = useTranslation();
  return (
    <LocationSection
      lat={offer.lat}
      lng={offer.lng}
      address={offer.address}
      directions={offer.directions}
      label={t('offer.sections.where')}
    />
  );
};
