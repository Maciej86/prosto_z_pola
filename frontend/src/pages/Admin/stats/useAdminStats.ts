import { useEffect, useState } from 'react';
import { getAdminStatsSummary, getAdminStatsTrends } from '../../../api/stats';
import type { AdminStatsSummary, AdminStatsTrends, StatsPeriod } from '../../../types/models';

/** Logika strony statystyk: jednorazowe summary + przeładowywalne trendy wg okresu. */
export const useAdminStats = () => {
  const [summary, setSummary] = useState<AdminStatsSummary | null>(null);
  const [trends, setTrends] = useState<AdminStatsTrends | null>(null);
  const [period, setPeriod] = useState<StatsPeriod>(30);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadingTrends, setLoadingTrends] = useState(true);
  // Osobne flagi błędu — summary i trendy ładują się niezależnie, więc niepowodzenie jednego
  // nie może mylić drugiego (i każda sekcja pokazuje własny komunikat zamiast wiecznego loadera).
  const [errorSummary, setErrorSummary] = useState(false);
  const [errorTrends, setErrorTrends] = useState(false);

  // Summary ładujemy raz przy montażu. Flaga `cancelled` + cleanup chronią przed setState
  // po odmontowaniu komponentu (klasyczny wzorzec, patrz useCategories.ts).
  useEffect(() => {
    let cancelled = false;
    // Reset stanu błędu przy (re)montażu, zanim wystartuje pobieranie — celowy synchroniczny setState.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setErrorSummary(false);
    void (async () => {
      try {
        const data = await getAdminStatsSummary();
        if (!cancelled) setSummary(data);
      } catch {
        if (!cancelled) setErrorSummary(true);
      } finally {
        if (!cancelled) setLoadingSummary(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Trendy przeładowujemy przy każdej zmianie `period`. Lokalna flaga `cancelled` sprawia,
  // że gdy admin szybko przełącza okres (np. 7→90), wolniejsza starsza odpowiedź nie nadpisze
  // stanu nowszego żądania — cleanup unieważnia poprzedni efekt, więc liczy się tylko ostatni.
  useEffect(() => {
    let cancelled = false;
    // Reset stanu ładowania/błędu przy zmianie okresu, zanim wystartuje pobieranie — celowy synchroniczny setState.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadingTrends(true);
    setErrorTrends(false);
    void (async () => {
      try {
        const data = await getAdminStatsTrends(period);
        if (!cancelled) setTrends(data);
      } catch {
        if (!cancelled) setErrorTrends(true);
      } finally {
        if (!cancelled) setLoadingTrends(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [period]);

  return { summary, trends, period, setPeriod, loadingSummary, loadingTrends, errorSummary, errorTrends };
};
