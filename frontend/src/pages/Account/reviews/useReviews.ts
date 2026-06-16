import { useCallback } from 'react';
import type { Review } from '../../../types/models';
import { listReviewsAboutMe, listReviewsByMe } from '../../../api/reviews';
import { useRole } from '../../../core/auth/useRole';
import { usePaginatedList } from '../shared/usePaginatedList';

/**
 * Logika zakładki Opinie (realne API, paginacja kursorowa). Rolnik: dwie listy (o mnie /
 * przeze mnie), klient: jedna (przeze mnie). Każda to `usePaginatedList`.
 */
export const useReviews = ({ pageSize = 15 }: { pageSize?: number } = {}) => {
  const { isFarmer } = useRole();

  const fetchAbout = useCallback(
    (cursor?: string) => listReviewsAboutMe(cursor, pageSize),
    [pageSize],
  );
  const fetchByMe = useCallback((cursor?: string) => listReviewsByMe(cursor, pageSize), [pageSize]);

  const aboutMe = usePaginatedList<Review>(fetchAbout, { enabled: isFarmer });
  const byMe = usePaginatedList<Review>(fetchByMe);

  return { isFarmer, aboutMe, byMe, loading: aboutMe.loading || byMe.loading };
};
