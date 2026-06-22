import { useCallback, useState } from 'react';
import { useDebouncedValue } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import { useTk } from '../../../core/i18n/useTk';
import type { AdminUser, AdminUserRoleFilter } from '../../../types/models';
import { ApiError } from '../../../api/client';
import { listUsers, blockUser, unblockUser, promoteUser, demoteUser, deleteUser } from '../../../api/admin';

/**
 * Logika listy użytkowników panelu admina: paginowana lista + filtr roli + szukajka,
 * akcje (block/unblock/promote/demote/remove) z ponownym pobraniem listy po akcji.
 *
 * Odświeżanie po akcji: `usePaginatedList` nie udostępnia metody `reload`.
 * Zamiast tego używamy licznika `reloadKey` w zależnościach `useCallback` —
 * inkrementacja tworzy nową referencję `fetchPage`, co wyzwala `useEffect`
 * w `usePaginatedList` i ładuje pierwszą stronę od nowa.
 */
export const useAdminUsers = () => {
  const { tk } = useTk();
  const [role, setRole] = useState<AdminUserRoleFilter>('all');
  const [query, setQuery] = useState('');
  // Debounce szukajki: bez tego każdy znak tworzyłby nową referencję fetchPage i wymuszał
  // przeładowanie listy (+ mignięcie loadera przez showLoaderOnReload) oraz żądanie do API.
  const [debouncedQuery] = useDebouncedValue(query, 300);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const fetchPage = useCallback(
    (cursor?: string) => listUsers(cursor, role, debouncedQuery),
    // reloadKey celowo w deps — jego zmiana tworzy nową referencję fetchPage,
    // co skutkuje przeładowaniem pierwszej strony w usePaginatedList
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [role, debouncedQuery, reloadKey],
  );

  const list = usePaginatedList<AdminUser>(fetchPage, { showLoaderOnReload: true });

  const runAction = useCallback(
    async (id: number, fn: (id: number) => Promise<unknown>) => {
      setBusyId(id);
      try {
        const result = await fn(id);
        const msg = (result as { message?: string } | null)?.message;
        notifications.show({ color: 'green', message: tk(msg ?? 'api.server.error') });
        setReloadKey((k) => k + 1);
      } catch (e) {
        if (e instanceof ApiError) {
          notifications.show({ color: 'red', message: tk(e.message) });
        } else {
          notifications.show({ color: 'red', message: tk('api.server.error') });
        }
      } finally {
        setBusyId(null);
      }
    },
    [tk],
  );

  return {
    users: list.items,
    loading: list.loading,
    loadingMore: list.loadingMore,
    hasMore: list.hasMore,
    loadMore: list.loadMore,
    role, setRole,
    query, setQuery,
    busyId,
    block: (id: number) => runAction(id, blockUser),
    unblock: (id: number) => runAction(id, unblockUser),
    promote: (id: number) => runAction(id, promoteUser),
    demote: (id: number) => runAction(id, demoteUser),
    remove: (id: number) => runAction(id, deleteUser),
  };
};
