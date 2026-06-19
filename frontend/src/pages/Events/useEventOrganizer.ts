import { useEffect, useState } from 'react';
import { getPublicFarmer } from '../../api/offers';
import type { OfferSeller } from '../../types/models';

/**
 * Pobiera profil organizatora wydarzenia jako OfferSeller (ten sam kształt co sprzedawca
 * oferty), żeby wyrenderować wspólny SellerCard. Cicho znika przy błędzie/braku (organizer=null).
 */
export const useEventOrganizer = (organizerId: number) => {
  const [organizer, setOrganizer] = useState<OfferSeller | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!Number.isInteger(organizerId) || organizerId <= 0) return;
    void (async () => {
      try {
        const data = await getPublicFarmer(organizerId);
        if (!cancelled) setOrganizer(data);
      } catch {
        if (!cancelled) setOrganizer(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizerId]);

  return { organizer };
};
