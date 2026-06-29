/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { reportsOpenCount } from '../../../api/reports';

interface OpenReportsValue {
  /** Liczba otwartych grup zgłoszeń (plakietka „Zgłoszenia" w nawigacji panelu). */
  count: number;
  /** Ponowne pobranie licznika z serwera — np. po domknięciu/usunięciu zgłoszenia. */
  refresh: () => void;
}

const OpenReportsContext = createContext<OpenReportsValue>({ count: 0, refresh: () => {} });

/** Hook: licznik otwartych zgłoszeń — jedno źródło dla nawigacji panelu (jak nieprzeczytane wiadomości). */
export const useOpenReports = (): OpenReportsValue => useContext(OpenReportsContext);

/**
 * Pobiera licznik otwartych grup zgłoszeń RAZ (przy montażu panelu) i udostępnia go przez kontekst.
 * `refresh()` woła ponowne pobranie — używamy go po domknięciu (Rozpatrzone/Odrzucone) lub akcji
 * moderacyjnej, żeby plakietka od razu odzwierciedlała stan (analogicznie do nieprzeczytanych wiadomości).
 * Cisza przy błędach — plakietka to dodatek, nie blokuje panelu.
 */
export const OpenReportsProvider = ({ children }: { children: ReactNode }) => {
  const [count, setCount] = useState(0);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { count: n } = await reportsOpenCount();
        if (!cancelled) setCount(n);
      } catch {
        /* plakietka opcjonalna — błąd ignorujemy */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tick]);

  return <OpenReportsContext.Provider value={{ count, refresh }}>{children}</OpenReportsContext.Provider>;
};
