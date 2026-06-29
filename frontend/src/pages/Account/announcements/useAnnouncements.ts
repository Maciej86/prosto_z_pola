import { useCallback, useEffect, useRef } from 'react';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import { useAnnouncementsBadge } from '../AnnouncementsBadgeContext';
import { listAnnouncements } from '../../../api/announcements';
import type { Announcement } from '../../../types/models';

/** Lista ogłoszeń usera; po wczytaniu 1. strony odświeża plakietkę (backend oznaczył przeczytane). */
export const useAnnouncements = () => {
  const { refresh } = useAnnouncementsBadge();
  const fetchPage = useCallback((cursor?: string) => listAnnouncements(cursor), []);
  const list = usePaginatedList<Announcement>(fetchPage, { showLoaderOnReload: true });

  // Po pierwszym udanym wczytaniu listy plakietka powinna zejść do 0.
  const refreshedRef = useRef(false);
  useEffect(() => {
    if (!list.loading && !refreshedRef.current) {
      refreshedRef.current = true;
      refresh();
    }
  }, [list.loading, refresh]);

  return {
    items: list.items, loading: list.loading, loadingMore: list.loadingMore,
    hasMore: list.hasMore, loadMore: list.loadMore,
  };
};
