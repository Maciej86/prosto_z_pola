import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import { hideReview, restoreReview, adminDeleteReviews } from '../../../api/moderation';

/**
 * Akcje moderacji opinii: hide/restore/usuń (pojedynczo) + usuń masowo. Notyfikacje +
 * przeładowanie listy po sukcesie. Wzór identyczny z useModerationActions (koperta ApiEnvelope).
 */
export const useModerationReviewActions = (reload: () => void, clearSelection: () => void) => {
  const { tk } = useTk();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [busyBulk, setBusyBulk] = useState(false);

  const run = useCallback(
    async (fn: () => Promise<unknown>, onDone: () => void) => {
      try {
        const result = await fn();
        const msg = (result as { message?: string } | null)?.message;
        notifications.show({ color: 'green', message: tk(msg ?? 'api.server.error') });
        reload();
      } catch (e) {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      } finally {
        onDone();
      }
    },
    [reload, tk],
  );

  const single = useCallback(
    (id: number, fn: () => Promise<unknown>) => {
      setBusyId(id);
      return run(fn, () => setBusyId(null));
    },
    [run],
  );

  return {
    busyId,
    busyBulk,
    hide: (id: number, reason?: string) => single(id, () => hideReview(id, reason)),
    restore: (id: number) => single(id, () => restoreReview(id)),
    remove: (id: number) => single(id, () => adminDeleteReviews([id])),
    removeMany: (ids: number[]) => {
      setBusyBulk(true);
      return run(() => adminDeleteReviews(ids), () => { setBusyBulk(false); clearSelection(); });
    },
  };
};
