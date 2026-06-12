import { useCallback, useEffect, useState } from 'react';
import { getMyOffers } from '../../api/offers';
import { ApiError } from '../../api/client';
import type { OfferListItem } from '../../types/models';

/**
 * Pobiera oferty zalogowanego rolnika. Zwraca stan ładowania/błędu i `reload`
 * (przyda się po akcjach statusów w Podkroku ③). Sam WIDOK renderuje `OffersTab`.
 */
export const useMyOffers = () => {
  const [offers, setOffers] = useState<OfferListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const errKey = (e: unknown) => (e instanceof ApiError ? e.message : 'api.server.error');

  // Pobranie startowe: inline IIFE w efekcie (setState dopiero PO await) + guard
  // `cancelled`, żeby nie ruszać stanu po odmontowaniu. `loading` startuje z useState(true).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await getMyOffers();
        if (!cancelled) {
          setOffers(data);
          setErrorKey(null);
        }
      } catch (e) {
        if (!cancelled) setErrorKey(errKey(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // `reload` (wołany z akcji użytkownika w Podkroku ③) — najpierw pokazuje loader.
  // Wywoływany ze zdarzeń, nie z efektu, więc synchroniczny setState jest tu OK.
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setOffers(await getMyOffers());
      setErrorKey(null);
    } catch (e) {
      setErrorKey(errKey(e));
    } finally {
      setLoading(false);
    }
  }, []);

  return { offers, loading, errorKey, reload };
};
