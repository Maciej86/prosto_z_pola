import { useEffect, useState } from 'react';
import { getFarmerOffers } from '../../api/offers';
import type { PublicOffer } from '../../types/models';

/** Pierwsza strona aktywnych ofert organizatora (sekcja „Oferty na to wydarzenie"). */
export const useEventFarmerOffers = (organizerId: number) => {
  const [offers, setOffers] = useState<PublicOffer[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!Number.isInteger(organizerId) || organizerId <= 0) {
        setLoading(false);
        return;
      }
      try {
        const page = await getFarmerOffers(organizerId, 'newest');
        if (!cancelled) setOffers(page.items);
      } catch {
        if (!cancelled) setOffers([]); // sekcja po prostu się nie pokaże
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizerId]);

  return { offers, loading };
};
