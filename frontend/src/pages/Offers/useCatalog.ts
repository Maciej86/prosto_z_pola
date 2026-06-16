import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { getPublicOffers } from '../../api/offers';
import type { PublicOffer } from '../../types/models';
import { parseSearchParams, type AppliedFilters } from './catalogParams';

// Hook = logika publicznego katalogu. `applied` (z URL) napędza `fetchPage`;
// zmiana URL ⇒ nowy fetchPage ⇒ usePaginatedList przeładowuje stronę 1.
export const useCatalog = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const applied = useMemo(() => parseSearchParams(searchParams), [searchParams]);

  // `applied` jest czystą pochodną `searchParams`, a `key` = searchParams.toString()
  // zmienia się dokładnie wtedy, gdy zmienia się `applied`. Dlatego zależymy tylko od
  // `key` (nie od `applied`) — żadnego stale-closure, bo każda zmiana filtrów = nowy key.
  const key = searchParams.toString();
  const fetchPage = useCallback(
    (cursor?: string) => getPublicOffers(applied, cursor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  // Katalog: loader przy zmianie filtrów/sortu jest bezpieczny — kontrolki filtrów są
  // zawsze widoczne (loader chowa tylko siatkę ofert, nie panel sterujący `fetchPage`).
  const list = usePaginatedList<PublicOffer>(fetchPage, { showLoaderOnReload: true });

  /** Nadpisuje wybrane parametry w URL (zatwierdzenie filtrów / zmiana sortu / punkt). */
  const apply = useCallback(
    (next: Partial<Record<string, string | null>>) => {
      setSearchParams((prev) => {
        const sp = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(next)) {
          if (v === null || v === '' || v === undefined) sp.delete(k);
          else sp.set(k, v);
        }
        return sp;
      });
    },
    [setSearchParams],
  );

  return { applied, ...list, apply };
};

export type { AppliedFilters };
