import { useCallback, useEffect, useRef, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { listMessages, sendMessageToConversation } from '../../../api/messages';
import { ApiError } from '../../../api/client';
import type { Message, Page } from '../../../types/models';

/** Scala nowe wiadomości po id (bez duplikatów), sortuje rosnąco po czasie. */
const mergeAscending = (prev: Message[], incoming: Message[]): Message[] => {
  const byId = new Map(prev.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id,
  );
};

/**
 * Logika jednej rozmowy. Backend zwraca strony NAJNOWSZE-pierwsze; my trzymamy listę
 * ROSNĄCO (do wyświetlania od góry). `loadOlder` dokłada starsze (kursor). Wysyłka dopina
 * wiadomość po udanym POST (pobiera najnowszą stronę).
 *
 * Brak pollingu/real-time: nowe wiadomości od drugiej strony pojawiają się dopiero po
 * ponownym wejściu w rozmowę. Aktualizację na żywo dorobimy później na WebSocketach
 * (wspólnie dla wiadomości, rezerwacji i opinii).
 */
export const useConversation = (conversationId: number) => {
  const { t } = useTranslation();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  // Aktualnie aktywna rozmowa — strażnik przed wyścigiem: późno rozwiązany fetch ze starego
  // wątku (send/loadOlder w locie podczas przełączenia czatu) nie może wmieszać się do nowego.
  const activeId = useRef(conversationId);

  const applyPage = useCallback((page: Page<Message>) => {
    // Strona przychodzi malejąco; do merge podajemy jak jest (merge sam sortuje).
    setMessages((prev) => mergeAscending(prev, page.items));
  }, []);

  // Pierwsze załadowanie + ustawienie kursora „starszych".
  useEffect(() => {
    activeId.current = conversationId;
    let cancelled = false;
    // Reset stanu przy zmianie rozmowy zanim wystartuje pobieranie — celowy synchroniczny setState.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMessages([]);
    setLoading(true);
    void (async () => {
      try {
        const page = await listMessages(conversationId, undefined, 30);
        if (cancelled) return;
        setMessages(mergeAscending([], page.items));
        setOlderCursor(page.nextCursor);
      } catch (e) {
        if (!cancelled) {
          notifications.show({
            color: 'red',
            message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId, t]);

  const loadOlder = useCallback(async () => {
    if (!olderCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await listMessages(conversationId, olderCursor, 30);
      if (conversationId !== activeId.current) return; // przełączono czat w trakcie — porzuć
      applyPage(page);
      setOlderCursor(page.nextCursor);
    } catch (e) {
      notifications.show({
        color: 'red',
        message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
      });
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, olderCursor, loadingOlder, applyPage, t]);

  const send = useCallback(
    async (body: string) => {
      const trimmed = body.trim();
      if (!trimmed) return false;
      setSending(true);
      try {
        await sendMessageToConversation(conversationId, trimmed);
        const page = await listMessages(conversationId, undefined, 30);
        if (conversationId === activeId.current) applyPage(page); // pomiń, jeśli zmieniono czat
        return true;
      } catch (e) {
        notifications.show({
          color: 'red',
          message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
        });
        return false;
      } finally {
        setSending(false);
      }
    },
    [conversationId, applyPage, t],
  );

  return { messages, loading, hasOlder: olderCursor !== null, loadingOlder, loadOlder, sending, send };
};
