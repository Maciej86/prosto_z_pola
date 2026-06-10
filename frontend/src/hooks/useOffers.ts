import { useCallback, useEffect, useState } from 'react';
import { getOffers } from '../api/offers';
import type { Offer } from '../types/models';

// Hook = cała logika listy ofert (stan, pobieranie, błędy).
// Widok (OffersPage) tylko go konsumuje i renderuje. Zgodnie z konwencją z CLAUDE.md.
export const useOffers = () => {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOffers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setOffers(await getOffers());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się pobrać ofert');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  return { offers, loading, error, reload: loadOffers };
};
