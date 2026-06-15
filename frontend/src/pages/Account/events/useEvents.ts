import { useEffect, useState } from 'react';
import type { Event } from '../../../types/models';
import { fetchAttendingEvents, fetchOrganizedEvents } from '../../../api/__mocks/events.mock';
import { useRole } from '../../../core/auth/useRole';

/**
 * Logika zakładki Wydarzenia. Rolnik dostaje dwie listy (organizuję / biorę udział),
 * klient tylko jedną (biorę udział). Dane na razie z mocków — podmiana na API to
 * zmiana importów `fetch…`.
 */
export const useEvents = () => {
  const { isFarmer } = useRole();
  const [attending, setAttending] = useState<Event[]>([]);
  const [organized, setOrganized] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);

  // Pobranie startowe: async IIFE, setState dopiero PO await (guard `cancelled`),
  // `loading` startuje z useState(true) — zgodnie z konwencją hooków w panelu.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [org, att] = await Promise.all(
        isFarmer
          ? [fetchOrganizedEvents(), fetchAttendingEvents()]
          : [Promise.resolve<Event[]>([]), fetchAttendingEvents()],
      );
      if (cancelled) return;
      setOrganized(org);
      setAttending(att);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [isFarmer]);

  return { isFarmer, attending, organized, loading };
};
