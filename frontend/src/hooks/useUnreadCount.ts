import { useEffect, useState } from 'react';
import { getUnreadCount } from '../api/messages';

/**
 * Liczba nieprzeczytanych wiadomości — pobierana RAZ przy montażu (bez pollingu).
 * Cisza przy błędach (plakietka to dodatek). Odświeżanie na żywo dorobimy później
 * na WebSocketach (wspólnie dla wiadomości, rezerwacji i opinii).
 */
export const useUnreadCount = (): number => {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { count: n } = await getUnreadCount();
        if (!cancelled) setCount(n);
      } catch {
        /* plakietka jest opcjonalna — błąd ignorujemy */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return count;
};
