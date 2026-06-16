import { useCallback, useEffect, useRef, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/client';
import type { Page } from '../types/models';

export interface PaginatedList<T> {
  items: T[];
  loading: boolean; // pierwsza strona
  loadingMore: boolean; // „Pokaż więcej" w toku
  error: boolean; // pierwsza strona nie wczytała się (błąd API)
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
  {
    enabled = true,
    showLoaderOnReload = false,
  }: { enabled?: boolean; showLoaderOnReload?: boolean } = {},
): PaginatedList<T> => {
  const { t } = useTranslation();
  const [items, setItems] = useState<T[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);

  // Zawsze-aktualna referencja `fetchPage` (aktualizowana w efekcie, nie w renderze) —
  // pozwala wykryć, że filtry zmieniły się w trakcie wiszącego „Pokaż więcej" i odrzucić
  // spóźnioną odpowiedź (inaczej dokleiłaby strony starej listy do nowej).
  const latestFetch = useRef(fetchPage);
  useEffect(() => {
    latestFetch.current = fetchPage;
  }, [fetchPage]);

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
      // Opcjonalnie: przeładowanie (zmiana `fetchPage` = nowe filtry/sort) pokazuje loader
      // i chowa starą listę. Robione TU (w efekcie, po commitcie), świadomie NIE w renderze —
      // render-fazowy setState potrafił zapętlić render („Too many re-renders"), zwłaszcza gdy
      // zmiana URL następuje tuż po montażu (np. prefill lokalizacji) lub gdy `loading`
      // steruje obecnością kontrolki zmieniającej `fetchPage`. Domyślnie wyłączone.
      if (showLoaderOnReload) setLoading(true);
      try {
        const page = await fetchPage();
        if (cancelled) return;
        setItems(page.items);
        setNextCursor(page.nextCursor);
        setError(false);
      } catch (e) {
        if (!cancelled) {
          setError(true);
          showError(e);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, fetchPage, showError, showLoaderOnReload]);

  const loadMore = useCallback(() => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    const captured = fetchPage;
    void (async () => {
      try {
        const page = await fetchPage(nextCursor);
        // Filtry zmieniły się w trakcie pobierania → odrzuć spóźnioną stronę (inaczej
        // dokleilibyśmy wyniki starej kwerendy do nowej, świeżo przeładowanej listy).
        if (latestFetch.current !== captured) return;
        setItems((prev) => [...prev, ...page.items]);
        setNextCursor(page.nextCursor);
      } catch (e) {
        if (latestFetch.current === captured) showError(e);
      } finally {
        setLoadingMore(false);
      }
    })();
  }, [nextCursor, loadingMore, fetchPage, showError]);

  const patch = useCallback((updater: (items: T[]) => T[]) => setItems(updater), []);

  return { items, loading, loadingMore, error, hasMore: nextCursor !== null, loadMore, patch };
};
