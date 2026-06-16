/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getFarmerOverview, type FarmerOverview } from '../../api/account';
import { useRole } from '../../core/auth/useRole';

interface AccountStatsValue extends FarmerOverview {
  loading: boolean;
  refresh: () => void;
}

const ZERO: FarmerOverview = { activeOffers: 0, pendingReservations: 0, reviewsUp: 0, reviewsDown: 0 };

const AccountStatsContext = createContext<AccountStatsValue>({ ...ZERO, loading: false, refresh: () => {} });

/** Hook: skróty liczbowe panelu rolnika (jedno źródło dla nagłówka, Przeglądu i Opinii). */
export const useAccountStats = (): AccountStatsValue => useContext(AccountStatsContext);

/**
 * Pobiera statystyki rolnika RAZ (przy montażu panelu) i udostępnia je przez kontekst.
 * Dla klienta nie pobiera (zera). `refresh()` do odświeżenia po akcjach zmieniających liczby.
 */
export const AccountStatsProvider = ({ children }: { children: ReactNode }) => {
  const { isFarmer } = useRole();
  const [stats, setStats] = useState<FarmerOverview>(ZERO);
  const [loading, setLoading] = useState(isFarmer);

  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  // Klient: stan początkowy jest już poprawny (ZERO + loading=false dzięki useState(isFarmer)),
  // więc efekt NIE resetuje synchronicznie. Pobranie tylko dla rolnika; setState dopiero PO await
  // — inline async IIFE jak w `usePaginatedList` (wzorzec lint-safe). `isFarmer` stabilne w sesji.
  useEffect(() => {
    if (!isFarmer) return;
    let cancelled = false;
    void (async () => {
      try {
        const data = await getFarmerOverview();
        if (!cancelled) setStats(data);
      } catch {
        // ciche niepowodzenie — statystyki to dodatek, nie blokują panelu
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isFarmer, tick]);

  return (
    <AccountStatsContext.Provider value={{ ...stats, loading, refresh }}>
      {children}
    </AccountStatsContext.Provider>
  );
};
