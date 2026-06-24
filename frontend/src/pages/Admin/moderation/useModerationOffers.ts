import { useCallback, useState } from 'react';
import { useDebouncedValue } from '@mantine/hooks';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import type { ModerationOffer } from '../../../types/models';
import { listModerationOffers } from '../../../api/moderation';

/**
 * Logika listy ofert moderacji panelu admina: paginowana lista + filtr statusu + szukajka.
 * Odświeżanie po akcji: `reloadKey` w zależnościach `fetchPage` — inkrementacja tworzy
 * nową referencję, co wyzwala `useEffect` w `usePaginatedList` i ładuje pierwszą stronę.
 */
export const useModerationOffers = () => {
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [debouncedQuery] = useDebouncedValue(query, 300);
  const [reloadKey, setReloadKey] = useState(0);

  const fetchPage = useCallback(
    (cursor?: string) => listModerationOffers(status, debouncedQuery, cursor),
    // reloadKey celowo w deps — jego zmiana tworzy nową referencję fetchPage,
    // co skutkuje przeładowaniem pierwszej strony w usePaginatedList
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [status, debouncedQuery, reloadKey],
  );

  const list = usePaginatedList<ModerationOffer>(fetchPage, { showLoaderOnReload: true });

  return {
    items: list.items,
    loading: list.loading,
    loadingMore: list.loadingMore,
    hasMore: list.hasMore,
    loadMore: list.loadMore,
    status,
    setStatus,
    query,
    setQuery,
    reload: () => setReloadKey((k) => k + 1),
  };
};
