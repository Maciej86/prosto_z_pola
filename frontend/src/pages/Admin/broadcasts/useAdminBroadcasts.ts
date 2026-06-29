import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import { listBroadcasts, deleteBroadcast } from '../../../api/broadcasts';
import type { Broadcast } from '../../../types/models';

/** Historia ogłoszeń + usuwanie. */
export const useAdminBroadcasts = () => {
  const { tk } = useTk();
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);
  const fetchPage = useCallback(
    (cursor?: string) => listBroadcasts(cursor),
    // reloadKey świadomie w deps (nie używany w ciele) — jego zmiana = nowa referencja
    // fetchPage = przeładowanie listy przez usePaginatedList; stąd suppress exhaustive-deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reloadKey],
  );
  const list = usePaginatedList<Broadcast>(fetchPage, { showLoaderOnReload: true });
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const remove = useCallback(
    async (id: number) => {
      setBusyId(id);
      try {
        const env = await deleteBroadcast(id);
        notifications.show({ color: 'green', message: tk(env.message) });
        reload();
      } catch (e) {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      } finally {
        setBusyId(null);
      }
    },
    [reload, tk],
  );

  return {
    items: list.items, loading: list.loading, loadingMore: list.loadingMore,
    hasMore: list.hasMore, loadMore: list.loadMore, reload, busyId, remove,
  };
};
