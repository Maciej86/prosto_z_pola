import { useCallback, useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../core/i18n/useTk';
import { ApiError } from '../../api/client';
import type { AdminThreadMessage, Page } from '../../types/models';

/**
 * Wspólna logika wątku administracji (panel admina i skrzynka użytkownika). Różni je tylko
 * źródło API — `fetchMessages`/`sendMessage` wstrzykuje konsument (MUSZĄ być stabilne, np.
 * `useCallback`, inaczej pętla przeładowań). Backend zwraca najnowsze-pierwsze (DESC) —
 * odwracamy do rosnącej, by najnowsza była na dole. 404 (brak wątku) = pusta historia.
 */
export const useChatThread = (
  fetchMessages: () => Promise<Page<AdminThreadMessage>>,
  sendMessage: (body: string) => Promise<unknown>,
) => {
  const { tk } = useTk();
  const [messages, setMessages] = useState<AdminThreadMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const page = await fetchMessages();
      setMessages([...page.items].reverse());
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setMessages([]);
      else notifications.show({ color: 'red', message: tk('api.server.error') });
    } finally {
      setLoading(false);
    }
  }, [fetchMessages, tk]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  const send = useCallback(
    async (body: string): Promise<boolean> => {
      setSending(true);
      try {
        await sendMessage(body);
        await reload();
        return true;
      } catch (e) {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
        return false;
      } finally {
        setSending(false);
      }
    },
    [sendMessage, reload, tk],
  );

  return { messages, loading, send, sending, reload };
};
