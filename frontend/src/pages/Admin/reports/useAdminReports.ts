import { useCallback, useState } from 'react';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import type { ReportGroup } from '../../../types/models';
import { listReports } from '../../../api/reports';

/** Lista kolejki zgłoszeń: filtr statusu + paginacja kursorowa + reload po akcji. */
export const useAdminReports = () => {
  const [status, setStatus] = useState('open');
  const [reloadKey, setReloadKey] = useState(0);
  // Trwa PRZEŁĄCZENIE filtra (select) — chowamy starą listę i pokazujemy loader.
  // Tylko przy zmianie statusu; reload po akcji (resolve/dismiss) odświeża listę w miejscu.
  const [switching, setSwitching] = useState(false);
  const fetchPage = useCallback(
    (cursor?: string) => listReports(status, cursor),
    // reloadKey świadomie w deps (nie używany w ciele) — jego zmiana = nowa referencja
    // fetchPage = przeładowanie listy przez usePaginatedList; stąd suppress exhaustive-deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [status, reloadKey],
  );
  const list = usePaginatedList<ReportGroup>(fetchPage, { showLoaderOnReload: true });

  // Świeża strona (nowa referencja items) = przełączanie zakończone. Wzorzec „dostosowania
  // stanu podczas renderu" (React) zamiast efektu — reset bez setState w useEffect.
  const [seenItems, setSeenItems] = useState(list.items);
  if (seenItems !== list.items) {
    setSeenItems(list.items);
    setSwitching(false);
  }

  const changeStatus = useCallback((s: string) => { setSwitching(true); setStatus(s); }, []);

  return {
    items: list.items, loading: list.loading, loadingMore: list.loadingMore,
    hasMore: list.hasMore, loadMore: list.loadMore, switching,
    status, setStatus: changeStatus, reload: () => setReloadKey((k) => k + 1),
  };
};
