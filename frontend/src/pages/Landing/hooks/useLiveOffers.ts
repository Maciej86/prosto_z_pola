import { useEffect, useState } from 'react';
import { getPublicOffers } from '../../../api/offers';
import type { PublicOffer } from '../../../types/models';
import type { AppliedFilters } from '../../Offers/catalogParams';

const NEWEST: AppliedFilters = {
  q: '',
  cats: [],
  pickupCrate: false,
  pickupSelfHarvest: false,
  point: null,
  loc: '',
  km: null,
  sort: 'newest',
};

/**
 * Prawdziwe, aktywne oferty do paska „Dziś na Zielonej Miedzy”. Pokazujemy je dopiero
 * od `min` sztuk — poniżej progu widok wyświetla uczciwy tekst o starcie zamiast pustki.
 * Zero liczb wymyślonych: wszystko z API.
 */
export const useLiveOffers = (min = 3, limit = 6) => {
  const [offers, setOffers] = useState<PublicOffer[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    void getPublicOffers(NEWEST)
      .then((page) => {
        if (alive) setOffers(page.items.slice(0, limit));
      })
      .catch(() => {
        if (alive) setOffers([]);
      })
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [limit]);

  return { offers, loaded, enough: offers.length >= min };
};
