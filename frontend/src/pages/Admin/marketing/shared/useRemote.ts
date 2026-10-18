import { useCallback, useEffect, useState } from 'react';

/**
 * Wczytuje dane z API przy montażu, przy zmianie `fetcher` (np. nowy filtr) i na żądanie
 * (`reload`). Flaga `cancelled` chroni przed nadpisaniem stanu przez spóźnioną, starszą
 * odpowiedź. `fetcher` MUSI być stabilny (useCallback) — inaczej pętla przeładowań.
 */
export const useRemote = <T,>(fetcher: () => Promise<T>, initial: T) => {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const next = await fetcher();
        if (!cancelled) {
          setData(next);
          setError(false);
        }
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetcher, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  return { data, setData, loading, error, reload };
};
