/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { announcementsUnreadCount } from '../../api/announcements';

interface AnnouncementsBadgeValue {
  /** Liczba nieprzeczytanych ogłoszeń (plakietka „Ogłoszenia"). */
  count: number;
  /** Ponowne pobranie licznika — po wejściu na zakładkę (backend oznaczył przeczytane). */
  refresh: () => void;
}

const AnnouncementsBadgeContext = createContext<AnnouncementsBadgeValue>({ count: 0, refresh: () => {} });

/** Hook: licznik nieprzeczytanych ogłoszeń — osobny od licznika wiadomości. */
export const useAnnouncementsBadge = (): AnnouncementsBadgeValue => useContext(AnnouncementsBadgeContext);

/** Pobiera licznik raz przy montażu panelu; `refresh()` zlicza ponownie po odczycie. Cisza przy błędach. */
export const AnnouncementsBadgeProvider = ({ children }: { children: ReactNode }) => {
  const [count, setCount] = useState(0);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { count: n } = await announcementsUnreadCount();
        if (!cancelled) setCount(n);
      } catch {
        /* plakietka opcjonalna — błąd ignorujemy */
      }
    })();
    return () => { cancelled = true; };
  }, [tick]);

  return (
    <AnnouncementsBadgeContext.Provider value={{ count, refresh }}>{children}</AnnouncementsBadgeContext.Provider>
  );
};
