import { useCallback, useState } from 'react';
import type { Review } from '../../../types/models';
import { listReviewsAboutMe, listReviewsByMe, type ReviewFilter } from '../../../api/reviews';
import { useRole } from '../../../core/auth/useRole';
import { usePaginatedList } from '../../../hooks/usePaginatedList';

/**
 * Logika zakładki Opinie (paginacja kursorowa). Rolnik: dwie listy (o mnie / przeze mnie),
 * klient: jedna (przeze mnie). Lista „o mnie" ma filtr werdyktu — jego zmiana re-inicjuje
 * paginację (przez zależność `fetchAbout` w `usePaginatedList`).
 */
export const useReviews = ({ pageSize = 15 }: { pageSize?: number } = {}) => {
  const { isFarmer } = useRole();
  const [aboutFilter, setAboutFilter] = useState<ReviewFilter>('all');

  const fetchAbout = useCallback(
    (cursor?: string) => listReviewsAboutMe(cursor, pageSize, aboutFilter),
    [pageSize, aboutFilter],
  );
  // reloadKey: zmiana referencji fetchByMe = świadomy reload pierwszej strony (po edycji opinii).
  const [reloadKey, setReloadKey] = useState(0);
  const fetchByMe = useCallback(
    (cursor?: string) => listReviewsByMe(cursor, pageSize),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pageSize, reloadKey],
  );

  const aboutMe = usePaginatedList<Review>(fetchAbout, { enabled: isFarmer });
  const byMe = usePaginatedList<Review>(fetchByMe);

  return {
    isFarmer,
    aboutMe,
    byMe,
    aboutFilter,
    setAboutFilter,
    reloadByMe: () => setReloadKey((k) => k + 1),
    loading: aboutMe.loading || byMe.loading,
  };
};
