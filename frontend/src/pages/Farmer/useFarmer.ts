import { useCallback, useEffect, useState } from 'react';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { getFarmerOffers, getPublicFarmer } from '../../api/offers';
import { ApiError } from '../../api/client';
import type { PublicFarmer, PublicOffer } from '../../types/models';
import type { CatalogSort } from '../Offers/catalogParams';

/**
 * Logika strony gospodarstwa: profil (jednorazowo) + lista jego ofert (paginacja
 * kursorowa, sort lokalny). `notFound` ⇒ 404 z API (brak/nie-rolnik). Sort tylko
 * 'newest'|'cheapest' ('nearest' nie ma sensu dla jednego rolnika).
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

  return { farmer, loadingFarmer, notFound, sort, setSort, ...list };
};
