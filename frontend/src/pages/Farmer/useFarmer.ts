import { useCallback, useEffect, useState } from 'react';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { getFarmerOffers, getPublicFarmer } from '../../api/offers';
import { getFarmerEvents } from '../../api/events';
import { ApiError } from '../../api/client';
import type { MyEvent, PublicFarmer, PublicOffer } from '../../types/models';
import type { CatalogSort } from '../Offers/catalogParams';

/**
 * Logika strony gospodarstwa: profil (jednorazowo) + lista jego ofert (paginacja kursorowa,
 * sort lokalny) ORAZ lista jego wydarzeń (`events`, osobny przełącznik na stronie).
 * `notFound` ⇒ 404 z API (brak/nie-rolnik). Sort ofert tylko 'newest'|'cheapest'.
 */
export const useFarmer = (id: number) => {
  const [farmer, setFarmer] = useState<PublicFarmer | null>(null);
  const [loadingFarmer, setLoadingFarmer] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [sort, setSort] = useState<CatalogSort>('newest');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoadingFarmer(true);
      setNotFound(false);
      try {
        const data = await getPublicFarmer(id);
        if (!cancelled) setFarmer(data);
      } catch (e) {
        if (!cancelled && e instanceof ApiError) setNotFound(true);
      } finally {
        if (!cancelled) setLoadingFarmer(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  // fetchPage MUSI być stabilny; zmiana id/sort = świadomy reload pierwszej strony.
  const fetchPage = useCallback(
    (cursor?: string) => getFarmerOffers(id, sort, cursor),
    [id, sort],
  );
  // `enabled: id > 0` — przy złym/pustym slugu (id=0) NIE pobieramy ofert: backend
  // potraktowałby `?seller=0` jako brak filtra i zwrócił cały katalog. Strona i tak
  // pokaże wtedy „nie znaleziono" (404 profilu), więc lista jest zbędna.
  const list = usePaginatedList<PublicOffer>(fetchPage, { showLoaderOnReload: true, enabled: id > 0 });

  // Wydarzenia rolnika — osobna lista paginowana (przełącznik Oferty/Wydarzenia na stronie).
  const fetchEvents = useCallback((cursor?: string) => getFarmerEvents(id, cursor), [id]);
  const events = usePaginatedList<MyEvent>(fetchEvents, { enabled: id > 0 });

  return { farmer, loadingFarmer, notFound, sort, setSort, ...list, events };
};
