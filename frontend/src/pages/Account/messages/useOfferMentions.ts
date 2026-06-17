import { useEffect, useState } from 'react';
import { listMentionableOffers } from '../../../api/messages';
import type { MentionableOffer } from '../../../types/models';

/** Pobiera aktywne oferty rolnika z wątku (raz na wątek). Ciche błędy — `@` to dodatek. */
export const useOfferMentions = (conversationId: number) => {
  const [offers, setOffers] = useState<MentionableOffer[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await listMentionableOffers(conversationId);
        if (!cancelled) setOffers(data);
      } catch {
        /* brak podpowiedzi przy błędzie */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  return offers;
};
