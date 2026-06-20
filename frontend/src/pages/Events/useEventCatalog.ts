import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { getPublicEvents } from '../../api/events';
import type { MyEvent } from '../../types/models';
import { parseEventSearchParams, type AppliedEventFilters } from './eventCatalogParams';

// Hook = logika publicznego katalogu wydarzeń. `applied` (z URL) napędza `fetchPage`;
// zmiana URL ⇒ nowy fetchPage ⇒ usePaginatedList przeładowuje stronę 1.
export const useEventCatalog = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const applied = useMemo(() => parseEventSearchParams(searchParams), [searchParams]);

  const key = searchParams.toString();
  const fetchPage = useCallback(
    (cursor?: string) => getPublicEvents(applied, cursor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  const list = usePaginatedList<MyEvent>(fetchPage, { showLoaderOnReload: true });

  // Bufor łączący wiele wywołań `apply` z jednego ticku (patrz useCatalog — analogiczny problem).
  const pendingRef = useRef<URLSearchParams | null>(null);
  useEffect(() => {
    pendingRef.current = null;
  });

  /** Nadpisuje wybrane parametry w URL (zatwierdzenie filtrów / punkt / presety). */
  const apply = useCallback(
    (next: Partial<Record<string, string | null>>) => {
      setSearchParams((prev) => {
        const sp = new URLSearchParams(pendingRef.current ?? prev);
        for (const [k, v] of Object.entries(next)) {
          if (v === null || v === '' || v === undefined) sp.delete(k);
          else sp.set(k, v);
        }
        pendingRef.current = sp;
        return sp;
      });
    },
    [setSearchParams],
  );

  return { applied, ...list, apply };
};

export type { AppliedEventFilters };
