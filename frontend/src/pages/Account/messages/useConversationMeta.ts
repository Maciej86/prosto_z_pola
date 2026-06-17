import { useEffect, useState } from 'react';
import { getConversation } from '../../../api/messages';
import type { ConversationMeta } from '../../../types/models';

/**
 * Pobiera metadane wątku (tożsamość rozmówcy) do nagłówka rozmowy. Błędy ciche —
 * gdy nie uda się pobrać, `meta` zostaje null i nagłówek pokaże ogólny tytuł.
 */
export const useConversationMeta = (conversationId: number) => {
  const [meta, setMeta] = useState<ConversationMeta | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Reset przy zmianie rozmowy zanim wystartuje pobieranie — celowy synchroniczny setState.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMeta(null);
    void (async () => {
      try {
        const data = await getConversation(conversationId);
        if (!cancelled) setMeta(data);
      } catch {
        /* cicho — nagłówek pokaże ogólny tytuł */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  return meta;
};
