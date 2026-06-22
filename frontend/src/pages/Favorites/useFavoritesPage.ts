import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { notifications } from '@mantine/notifications';
import { useFavorites } from '../../hooks/useFavorites';
import { getPublicOffersBatch, getPublicEventsBatch } from '../../api/favorites';
import type { FavoriteOffer, MyEvent } from '../../types/models';

/**
 * Logika strony „Ulubione": czyta ID z localStorage (useFavorites), dociąga dane batchem
 * i wylicza „usunięte" jako różnicę (zapisane ID − zwrócone przez backend). Backend zwraca
 * też rekordy wycofane/ukryte (z flagą), więc tu nie filtrujemy po statusie.
 */
export const useFavoritesPage = () => {
  const { t } = useTranslation();
  const { offerIds, eventIds } = useFavorites();
  const [offers, setOffers] = useState<FavoriteOffer[]>([]);
  const [events, setEvents] = useState<MyEvent[]>([]);
  const [deletedOfferIds, setDeletedOfferIds] = useState<number[]>([]);
  const [deletedEventIds, setDeletedEventIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Klucze prymitywne (string) — efekt re-pobiera tylko gdy realnie zmieni się ZBIÓR ID,
  // nie przy każdej nowej referencji tablicy z hooka.
  const offerKey = offerIds.join(',');
  const eventKey = eventIds.join(',');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [o, e] = await Promise.all([
          getPublicOffersBatch(offerIds),
          getPublicEventsBatch(eventIds),
        ]);
        if (cancelled) return;
        setOffers(o);
        setEvents(e);
        setError(false);
        // Zachowujemy kolejność z localStorage (najnowsze pierwsze): sortujemy wynik wg ID-listy.
        const oFound = new Set(o.map((x) => x.id));
        const eFound = new Set(e.map((x) => x.id));
        setDeletedOfferIds(offerIds.filter((id) => !oFound.has(id)));
        setDeletedEventIds(eventIds.filter((id) => !eFound.has(id)));
      } catch {
        if (!cancelled) {
          setError(true);
          notifications.show({ color: 'red', message: t('favorites.error') });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerKey, eventKey, t]);

  // Kolejność kart = kolejność ID w localStorage (najnowsze pierwsze).
  const orderBy = <T extends { id: number }>(items: T[], ids: number[]): T[] => {
    const map = new Map(items.map((x) => [x.id, x]));
    return ids.map((id) => map.get(id)).filter((x): x is T => x != null);
  };

  return {
    offers: orderBy(offers, offerIds),
    events: orderBy(events, eventIds),
    deletedOfferIds,
    deletedEventIds,
    loading,
    error,
  };
};
