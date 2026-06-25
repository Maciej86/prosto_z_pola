import { useCallback, useState } from 'react';
import { useDebouncedValue } from '@mantine/hooks';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import type { ModerationReview } from '../../../types/models';
import { listModerationReviews } from '../../../api/moderation';

/**
 * Logika listy opinii moderacji: paginacja + filtr widoczności + szukajka (debounce 300ms)
 * + zaznaczanie masowe (Set id). Odświeżanie po akcji przez `reloadKey` w deps `fetchPage`.
 */
export const useModerationReviews = () => {
  const [visibility, setVisibility] = useState('all');
  const [query, setQuery] = useState('');
  const [debouncedQuery] = useDebouncedValue(query, 300);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const fetchPage = useCallback(
    (cursor?: string) => listModerationReviews(visibility, debouncedQuery, cursor),
    // reloadKey celowo w deps — nowa referencja wyzwala przeładowanie pierwszej strony
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibility, debouncedQuery, reloadKey],
  );

  const list = usePaginatedList<ModerationReview>(fetchPage, { showLoaderOnReload: true });

  const toggle = useCallback((id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const selectAllOnPage = useCallback(() => {
    setSelected(new Set(list.items.map((r) => r.id)));
  }, [list.items]);

  const clearSelection = useCallback(() => setSelected(new Set()), []);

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
    reload: () => { setReloadKey((k) => k + 1); setSelected(new Set()); },
    selected,
    toggle,
    selectAllOnPage,
    clearSelection,
  };
};
