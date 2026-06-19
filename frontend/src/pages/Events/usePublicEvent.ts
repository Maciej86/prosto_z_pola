import { useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { getPublicEvent } from '../../api/events';
import { ApiError } from '../../api/client';
import { getAnonToken } from '../../core/anonToken';
import type { PublicEventDetail } from '../../types/models';

/** Logika strony wydarzenia: pobranie szczegółów; 404 → notFound; inny błąd → toast. */
export const usePublicEvent = (id: number) => {
  const { t } = useTranslation();
  const [event, setEvent] = useState<PublicEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setNotFound(false);
      if (!Number.isInteger(id) || id <= 0) {
        setEvent(null);
        setNotFound(true);
        setLoading(false);
        return;
      }
      try {
        const data = await getPublicEvent(id, getAnonToken());
        if (!cancelled) setEvent(data);
      } catch (e) {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 404) setNotFound(true);
        else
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
  }, [id, t]);

  return { event, loading, notFound };
};
