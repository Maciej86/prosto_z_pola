import { useCallback, useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { archiveOffer, deleteOffer, getMyOffers, restoreOffer } from '../../../api/offers';
import { ApiError } from '../../../api/client';
import type { OfferListItem } from '../../../types/models';

const errKey = (e: unknown) => (e instanceof ApiError ? e.message : 'api.server.error');

/**
 * Pobiera oferty zalogowanego rolnika. Zwraca stan ładowania/błędu i `reload`
 * (przyda się po akcjach statusów w Podkroku ③). Sam WIDOK renderuje `OffersList`.
 */
export const useMyOffers = () => {
  const { t } = useTranslation();
  const [offers, setOffers] = useState<OfferListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);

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

  // Akcje statusów (Podkrok ③). Wykonują żądanie, pokazują wynik i odświeżają listę.
  // Rzucają dalej przy błędzie, żeby modal w widoku mógł zostać otwarty (nie zamykać go).
  const runAction = useCallback(
    async (action: () => Promise<{ message: string }>) => {
      try {
        const res = await action();
        const msg = t(res.message as never);
        if (msg) notifications.show({ color: 'green', message: msg });
        await reload();
      } catch (e) {
        notifications.show({ color: 'red', message: t(errKey(e) as never) });
        throw e;
      }
    },
    [reload, t],
  );

  const archive = useCallback((id: number) => runAction(() => archiveOffer(id)), [runAction]);
  const restore = useCallback((id: number) => runAction(() => restoreOffer(id)), [runAction]);
  const remove = useCallback((id: number) => runAction(() => deleteOffer(id)), [runAction]);

  return { offers, loading, errorKey, reload, archive, restore, remove };
};
