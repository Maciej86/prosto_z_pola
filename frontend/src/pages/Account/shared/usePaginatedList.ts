import { useCallback, useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../../api/client';
import type { Page } from '../../../types/models';

export interface PaginatedList<T> {
  items: T[];
  loading: boolean; // pierwsza strona
  loadingMore: boolean; // „Pokaż więcej" w toku
  hasMore: boolean;
  loadMore: () => void;
  patch: (updater: (items: T[]) => T[]) => void; // optymistyczna podmiana w załadowanych
}

/**
 * Lista paginowana kursorem. `fetchPage(cursor?)` zwraca stronę z API; MUSI być stabilny
 * (useCallback w wołającym), bo jego zmiana = świadomy reload pierwszej strony. `enabled:false`
 * → nic nie pobiera (lista, której rola nie ma). `patch` służy optymistycznym zmianom statusu.
 */
export const usePaginatedList = <T>(
  fetchPage: (cursor?: string) => Promise<Page<T>>,
  { enabled = true }: { enabled?: boolean } = {},
): PaginatedList<T> => {
  const { t } = useTranslation();
  const [items, setItems] = useState<T[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [loadingMore, setLoadingMore] = useState(false);

  const showError = useCallback(
    (e: unknown) =>
      notifications.show({
        color: 'red',
        message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
      }),
    [t],
  );

  // Lista wyłączona (np. `incoming` u klienta) startuje z poprawnym stanem początkowym
  // (items [], cursor null, loading = enabled), więc efekt nie resetuje synchronicznie —
  // tylko pobiera pierwszą stronę, gdy włączona. `enabled` (= rola) jest stabilne w sesji.
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      try {
        const page = await fetchPage();
        if (cancelled) return;
        setItems(page.items);
        setNextCursor(page.nextCursor);
      } catch (e) {
        if (!cancelled) showError(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, fetchPage, showError]);

  const loadMore = useCallback(() => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    void (async () => {
      try {
        const page = await fetchPage(nextCursor);
        setItems((prev) => [...prev, ...page.items]);
        setNextCursor(page.nextCursor);
      } catch (e) {
        showError(e);
      } finally {
        setLoadingMore(false);
      }
    })();
  }, [nextCursor, loadingMore, fetchPage, showError]);

  const patch = useCallback((updater: (items: T[]) => T[]) => setItems(updater), []);

  return { items, loading, loadingMore, hasMore: nextCursor !== null, loadMore, patch };
};
