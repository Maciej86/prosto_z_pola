import { useCallback, useState } from 'react';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import type { AdminConversationSummary } from '../../../types/models';
import { listAdminConversations } from '../../../api/adminMessages';

/**
 * Paginowana lista wątków administracji w panelu admina.
 *
 * Odświeżanie: `usePaginatedList` nie udostępnia metody `reload`. Licznik `reloadKey`
 * w zależnościach `fetchPage` tworzy nową referencję po inkrementacji, co wyzwala
 * ponowne pobranie pierwszej strony w `usePaginatedList`.
 */
export const useAdminConversations = () => {
  const [reloadKey, setReloadKey] = useState(0);

  const fetchPage = useCallback(
    (cursor?: string) => listAdminConversations(cursor),
    // reloadKey celowo w deps — inkrementacja tworzy nową referencję fetchPage
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reloadKey],
  );

  const list = usePaginatedList<AdminConversationSummary>(fetchPage, { showLoaderOnReload: true });

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  return {
    items: list.items,
    loading: list.loading,
    loadingMore: list.loadingMore,
    hasMore: list.hasMore,
    loadMore: list.loadMore,
    reload,
  };
};
