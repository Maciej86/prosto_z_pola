import { useEffect, useState } from 'react';
import type { MentionableOffer } from '../../types/models';

/**
 * Pobiera aktywne oferty do podpowiedzi `@` (raz na `key`). Wspólny dla obu kontekstów:
 * panel użytkownika (`listMentionableOffers` po conversationId) i panel admina
 * (`listAdminMentionableOffers` po userId). Ciche błędy — `@` to dodatek.
 */
export const useMentionableOffers = (
  key: number,
  fetchOffers: (key: number) => Promise<MentionableOffer[]>,
) => {
  const [offers, setOffers] = useState<MentionableOffer[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await fetchOffers(key);
        if (!cancelled) setOffers(data);
      } catch {
        /* brak podpowiedzi przy błędzie */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, fetchOffers]);

  return offers;
};
