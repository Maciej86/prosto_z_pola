/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getUnreadCount } from '../../api/messages';

interface UnreadMessagesValue {
  /** Łączna liczba nieprzeczytanych wiadomości we WSZYSTKICH wątkach (plakietka w nawigacji). */
  count: number;
  /** Ponowne pobranie licznika z serwera — np. po otwarciu wątku (backend oznaczył go przeczytanym). */
  refresh: () => void;
}

const UnreadMessagesContext = createContext<UnreadMessagesValue>({ count: 0, refresh: () => {} });

/** Hook: łączny licznik nieprzeczytanych — jedno źródło dla nawigacji panelu. */
export const useUnreadMessages = (): UnreadMessagesValue => useContext(UnreadMessagesContext);

/**
 * Pobiera łączny licznik nieprzeczytanych RAZ (przy montażu panelu) i udostępnia go przez kontekst.
 * `refresh()` woła ponowne pobranie — używamy go po wczytaniu wątku, bo backend oznacza wiadomości
 * przeczytanymi przy pobraniu historii, więc świeże zliczenie zdejmuje je z plakietki.
 * Cisza przy błędach — plakietka to dodatek, nie blokuje panelu.
 */
export const UnreadMessagesProvider = ({ children }: { children: ReactNode }) => {
  const [count, setCount] = useState(0);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { count: n } = await getUnreadCount();
        if (!cancelled) setCount(n);
      } catch {
        /* plakietka opcjonalna — błąd ignorujemy */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tick]);

  return (
    <UnreadMessagesContext.Provider value={{ count, refresh }}>{children}</UnreadMessagesContext.Provider>
  );
};
