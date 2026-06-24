import { useCallback, useState } from 'react';
import { useDebouncedValue } from '@mantine/hooks';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import type { ModerationEvent } from '../../../types/models';
import { listModerationEvents } from '../../../api/moderation';

/**
 * Logika listy wydarzeń moderacji panelu admina: paginowana lista + filtr widoczności + szukajka.
 * Odświeżanie po akcji: `reloadKey` w zależnościach `fetchPage` — inkrementacja tworzy
 * nową referencję, co wyzwala `useEffect` w `usePaginatedList` i ładuje pierwszą stronę.
 */
export const useModerationEvents = () => {
  const [visibility, setVisibility] = useState('all');
  const [query, setQuery] = useState('');
  const [debouncedQuery] = useDebouncedValue(query, 300);
  const [reloadKey, setReloadKey] = useState(0);

  const fetchPage = useCallback(
    (cursor?: string) => listModerationEvents(visibility, debouncedQuery, cursor),
    // reloadKey celowo w deps — jego zmiana tworzy nową referencję fetchPage,
    // co skutkuje przeładowaniem pierwszej strony w usePaginatedList
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibility, debouncedQuery, reloadKey],
  );

  const list = usePaginatedList<ModerationEvent>(fetchPage, { showLoaderOnReload: true });

  return {
    items: list.items,
    loading: list.loading,
    loadingMore: list.loadingMore,
    hasMore: list.hasMore,
    loadMore: list.loadMore,
    visibility,
    setVisibility,
    query,
    setQuery,
    reload: () => setReloadKey((k) => k + 1),
  };
};
