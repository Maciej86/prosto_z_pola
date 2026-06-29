import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import { resolveReports, listReportsForContent } from '../../../api/reports';
import type { ReportGroup, ReportItem } from '../../../types/models';

const keyOf = (g: Pick<ReportGroup, 'contentType' | 'contentId'>) => `${g.contentType}:${g.contentId}`;

/** Akcje kolejki: domknięcie grupy (resolve/dismiss) + dociągnięcie zgłoszeń grupy (rozwinięcie). */
export const useReportActions = (reload: () => void) => {
  const { tk } = useTk();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  // Który status jest aktualnie domykany — by loader pokazać tylko na klikniętym przycisku.
  const [busyStatus, setBusyStatus] = useState<'resolved' | 'dismissed' | null>(null);

  const resolve = useCallback(
    async (g: Pick<ReportGroup, 'contentType' | 'contentId'>, status: 'resolved' | 'dismissed') => {
      setBusyKey(keyOf(g));
      setBusyStatus(status);
      try {
        const env = await resolveReports({ contentType: g.contentType, contentId: g.contentId, status });
        notifications.show({ color: 'green', message: tk(env.message) });
        reload();
      } catch (e) {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      } finally {
        setBusyKey(null);
        setBusyStatus(null);
      }
    },
    [reload, tk],
  );

  const expand = useCallback(
    (g: Pick<ReportGroup, 'contentType' | 'contentId'>): Promise<ReportItem[]> =>
      listReportsForContent(g.contentType, g.contentId),
    [],
  );

  return { busyKey, busyStatus, resolve, expand };
};
