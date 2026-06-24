import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import { hideEventAdmin, restoreEventAdmin, adminDeleteEvent } from '../../../api/moderation';

/**
 * Akcje moderacji wydarzeń panelu admina: hide/restore/remove z notyfikacjami i przeładowaniem
 * listy po sukcesie. Przyjmuje `reload` z `useModerationEvents` — po akcji inkrementuje
 * reloadKey w tamtym hooku, co wyzwala nowe pobranie pierwszej strony.
 *
 * Asymetria API: hide/restore/remove używają apiPost/apiSend i zwracają KOPERTĘ (ApiEnvelope),
 * więc `message` czytamy z wyniku bezpośrednio (envelope.message) — w odróżnieniu od apiGet,
 * który zwraca samo data. Wzór identyczny z runAction w useAdminUsers.
 */
export const useModerationEventActions = (reload: () => void) => {
  const { tk } = useTk();
  const [busyId, setBusyId] = useState<number | null>(null);

  const runAction = useCallback(
    async (id: number, fn: () => Promise<unknown>) => {
      setBusyId(id);
      try {
        const result = await fn();
        const msg = (result as { message?: string } | null)?.message;
        notifications.show({ color: 'green', message: tk(msg ?? 'api.server.error') });
        reload();
      } catch (e) {
        if (e instanceof ApiError) {
          notifications.show({ color: 'red', message: tk(e.message) });
        } else {
          notifications.show({ color: 'red', message: tk('api.server.error') });
        }
      } finally {
        setBusyId(null);
      }
    },
    [reload, tk],
  );

  return {
    busyId,
    hide: (id: number, reason?: string) => runAction(id, () => hideEventAdmin(id, reason)),
    restore: (id: number, reason?: string) => runAction(id, () => restoreEventAdmin(id, reason)),
    remove: (id: number, reason?: string) => runAction(id, () => adminDeleteEvent(id, reason)),
  };
};
