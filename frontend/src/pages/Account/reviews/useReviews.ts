import { useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import type { Review } from '../../../types/models';
import { listReviewsAboutMe, listReviewsByMe } from '../../../api/reviews';
import { ApiError } from '../../../api/client';
import { useRole } from '../../../core/auth/useRole';

/**
 * Logika zakładki Opinie (realne API). Rolnik dostaje dwie listy (o mnie / napisane
 * przeze mnie), klient tylko jedną (napisane przeze mnie). Sort: najnowsze na górze (API).
 */
export const useReviews = () => {
  const { t } = useTranslation();
  const { isFarmer } = useRole();
  const [aboutMe, setAboutMe] = useState<Review[]>([]);
  const [byMe, setByMe] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  // `loading` startuje z useState(true); setState dopiero PO await (guard `cancelled`).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [about, mine] = await Promise.all([
          isFarmer ? listReviewsAboutMe() : Promise.resolve<Review[]>([]),
          listReviewsByMe(),
        ]);
        if (cancelled) return;
        setAboutMe(about);
        setByMe(mine);
      } catch (e) {
        if (!cancelled)
          notifications.show({
            color: 'red',
            message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
          });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isFarmer, t]);

  return { isFarmer, aboutMe, byMe, loading };
};
