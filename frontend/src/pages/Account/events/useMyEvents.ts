import { useCallback, useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { deleteEvent, getMyEvents, hideEvent, showEvent } from '../../../api/events';
import { ApiError } from '../../../api/client';
import type { MyEvent } from '../../../types/models';

const errKey = (e: unknown) => (e instanceof ApiError ? e.message : 'api.server.error');

/** Wydarzenia rolnika („Organizuję") + akcje ukryj/pokaż/usuń. Widok: MyEventsList. */
export const useMyEvents = () => {
  const { t } = useTranslation();
  const [events, setEvents] = useState<MyEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await getMyEvents();
        if (!cancelled) { setEvents(data); setErrorKey(null); }
      } catch (e) {
        if (!cancelled) setErrorKey(errKey(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    try { setEvents(await getMyEvents()); setErrorKey(null); }
    catch (e) { setErrorKey(errKey(e)); }
    finally { setLoading(false); }
  }, []);

  const runAction = useCallback(
    async (action: () => Promise<{ message: string }>) => {
      try {
        const res = await action();
        const msg = t(res.message as never);
        if (msg) notifications.show({ color: 'green', message: msg });
        await reload();
      } catch (e) {
        notifications.show({ color: 'red', message: t(errKey(e) as never) });
        throw e;
      }
    },
    [reload, t],
  );

  const hide = useCallback((id: number) => runAction(() => hideEvent(id)), [runAction]);
  const show = useCallback((id: number) => runAction(() => showEvent(id)), [runAction]);
  const remove = useCallback((id: number) => runAction(() => deleteEvent(id)), [runAction]);

  return { events, loading, errorKey, reload, hide, show, remove };
};
