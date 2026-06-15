import { useCallback, useEffect, useState } from 'react';
import { getPublicOffers, getPublicCategories } from '../../../api/offers';
import type { PublicOffer, Category } from '../../../types/models';

// Hook = cała logika publicznego katalogu (stan ofert, kategorie do filtrów, błędy).
// Widok (OffersPage) tylko go konsumuje i renderuje. Zgodnie z konwencją z CLAUDE.md.
export const useOffers = () => {
  const [offers, setOffers] = useState<PublicOffer[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Pobranie startowe: inline IIFE w efekcie (setState dopiero PO await) + guard
  // `cancelled`, żeby nie ruszać stanu po odmontowaniu. Oferty i kategorie równolegle.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [list, cats] = await Promise.all([getPublicOffers(), getPublicCategories()]);
        if (!cancelled) {
          setOffers(list);
          setCategories(cats);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Nie udało się pobrać ofert');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // `reload` wołany ze zdarzeń (nie z efektu), więc synchroniczny setState jest tu OK.
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [list, cats] = await Promise.all([getPublicOffers(), getPublicCategories()]);
      setOffers(list);
      setCategories(cats);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się pobrać ofert');
    } finally {
      setLoading(false);
    }
  }, []);

  return { offers, categories, loading, error, reload };
};
