import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import type { MyEvent } from '../../../types/models';
import { getAttendingEvents, leaveEvent, type EventStatusFilter } from '../../../api/events';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import { useTk } from '../../../core/i18n/useTk';

/**
 * „Biorę udział" — paginacja kursorowa (jak rezerwacje) + filtr statusu
 * (wszystkie/obecne/nadchodzące/zakończone). Zmiana filtra re-inicjuje stronę przez zależność
 * `fetchPage`. „Organizuję" obsługuje useMyEvents.
 */
export const useEvents = ({ pageSize = 15 }: { pageSize?: number } = {}) => {
  const { tk } = useTk();

  const [filter, setFilter] = useState<EventStatusFilter>('all');
  const fetchPage = useCallback(
    (cursor?: string) => getAttendingEvents(cursor, pageSize, filter),
    [pageSize, filter],
  );
  const attending = usePaginatedList<MyEvent>(fetchPage);

  // Rezygnacja: na sukces usuwamy z załadowanych (optymistycznie, przez patch). Błąd → toast
  // i rzucamy dalej, by karta zdjęła stan „busy".
  const { patch } = attending;
  const leave = useCallback(
    async (id: number) => {
      try {
        await leaveEvent(id);
        patch((items) => items.filter((e) => e.id !== id));
      } catch {
        notifications.show({ color: 'red', message: tk('account.events.list.leaveError') });
        throw new Error('leave failed');
      }
    },
    [patch, tk],
  );

  return { attending, filter, setFilter, leave };
};
