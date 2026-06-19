import { useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import type { Event } from '../../../types/models';
import { fetchAttendingEvents } from '../../../api/__mocks/events.mock';
import { getMyEvents } from '../../../api/events';
import { useRole } from '../../../core/auth/useRole';
import { useTk } from '../../../core/i18n/useTk';

/**
 * Logika zakładki Wydarzenia. „Organizuję" (rolnik) pobieramy z API; „Biorę udział"
 * zostaje na razie z mocka — realne uczestnictwo doda Podsystem B. Klient widzi tylko
 * „Biorę udział".
 */
export const useEvents = () => {
  const { isFarmer } = useRole();
  const { tk } = useTk();
  const [attending, setAttending] = useState<Event[]>([]);
  const [organized, setOrganized] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);

  // Pobranie startowe: setState dopiero PO await (guard `cancelled`); API może rzucić,
  // więc owijamy w try/catch (mock nie rzucał).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [org, att] = await Promise.all([
          isFarmer ? getMyEvents() : Promise.resolve<Event[]>([]),
          fetchAttendingEvents(),
        ]);
        if (cancelled) return;
        setOrganized(org);
        setAttending(att);
      } catch {
        if (!cancelled) notifications.show({ color: 'red', message: tk('api.server.error') });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isFarmer, tk]);

  return { isFarmer, attending, organized, loading };
};
