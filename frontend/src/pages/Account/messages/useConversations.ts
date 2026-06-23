import { useCallback, useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { listConversations } from '../../../api/messages';
import { ApiError } from '../../../api/client';
import type { ConversationSummary } from '../../../types/models';

/** Pobiera i odświeża listę czatów. Backend sortuje (nieprzeczytane → po dacie). */
export const useConversations = () => {
  const { t } = useTranslation();
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    try {
      setItems(await listConversations());
      setError(false);
    } catch (e) {
      setError(true);
      notifications.show({
        color: 'red',
        message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
      });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // reload jest stabilne (useCallback); wołamy je raz na mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Otwarcie wątku oznacza go przeczytanym na backendzie (przy pobraniu historii) —
  // zerujemy licznik lokalnie, żeby plakietka zniknęła bez ponownego pobierania listy.
  const markRead = useCallback((id: number) => {
    setItems((prev) => {
      // Bail-out gdy nic do wyzerowania — zwracamy TĘ SAMĄ referencję, żeby nie wywołać
      // pętli w efektach zależnych od `items` (wątek administracji w ConversationsList).
      if (!prev.some((c) => c.id === id && c.unreadCount > 0)) return prev;
      return prev.map((c) => (c.id === id && c.unreadCount > 0 ? { ...c, unreadCount: 0 } : c));
    });
  }, []);

  return { items, loading, error, reload, markRead };
};
