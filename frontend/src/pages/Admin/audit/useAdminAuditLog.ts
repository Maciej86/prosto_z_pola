import { useCallback, useState } from 'react';
import dayjs from 'dayjs';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import { listAuditLog } from '../../../api/audit';
import type { AuditRow } from '../../../types/models';

/** Zastosowane filtry — TYLKO one sterują fetchem (zmieniane przyciskiem „Pokaż"). */
interface AppliedFilters {
  action: string;
  entityType: string;
  q: string;
  from: string | null;
  to: string | null;
}

const EMPTY_APPLIED: AppliedFilters = { action: '', entityType: '', q: '', from: null, to: null };

/**
 * Lista audit logu: filtry ODROCZONE — zmiana selecta/szukajki/dat nie odpala fetchu,
 * dopiero `apply()` (przycisk „Pokaż") stosuje stan roboczy i przeładowuje listę.
 */
export const useAdminAuditLog = () => {
  // Stan roboczy paska filtrów (edytowany na bieżąco, BEZ efektu ubocznego).
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [q, setQ] = useState('');
  const [range, setRange] = useState<[string | null, string | null]>([null, null]);

  // Stan zastosowany (po „Pokaż") — nowa referencja = przeładowanie pierwszej strony.
  const [applied, setApplied] = useState<AppliedFilters>(EMPTY_APPLIED);

  const apply = useCallback(() => {
    setApplied({ action, entityType, q: q.trim(), from: range[0], to: range[1] });
  }, [action, entityType, q, range]);

  const fetchPage = useCallback(
    (cursor?: string) =>
      listAuditLog(
        {
          action: applied.action || undefined,
          entityType: applied.entityType || undefined,
          q: applied.q || undefined,
          from: applied.from ? dayjs(applied.from).startOf('day').toISOString() : undefined,
          to: applied.to ? dayjs(applied.to).endOf('day').toISOString() : undefined,
        },
        cursor,
      ),
    [applied],
  );

  const list = usePaginatedList<AuditRow>(fetchPage, { showLoaderOnReload: true });

  return {
    items: list.items, loading: list.loading, loadingMore: list.loadingMore,
    hasMore: list.hasMore, loadMore: list.loadMore,
    action, setAction, entityType, setEntityType, q, setQ, range, setRange, apply,
  };
};
