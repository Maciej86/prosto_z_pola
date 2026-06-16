import { Stack } from '@mantine/core';
import { ClipboardList } from 'lucide-react';
import type { Reservation } from '../../../types/models';
import { ReservationCard } from './ReservationCard';
import type { BusyState } from './useReservations';
import { EmptyState } from '../shared/ListStates';

export interface ReservationListProps {
  reservations: Reservation[];
  perspective: 'farmer' | 'customer';
  busy?: BusyState | null;
  emptyMessage: string;
  onShowQr?: (r: Reservation) => void;
  onConfirm?: (id: number) => void;
  onReject?: (id: number) => void;
  onCancel?: (id: number) => void;
  onPickup?: (id: number) => void;
  onReview?: (r: Reservation) => void;
}

/** Lista boksów rezerwacji + pusty stan. Współdzielona przez Przegląd i Rezerwacje. */
export const ReservationList = ({
  reservations,
  perspective,
  busy,
  emptyMessage,
  onShowQr,
  onConfirm,
  onReject,
  onCancel,
  onPickup,
  onReview,
}: ReservationListProps) => {
  if (reservations.length === 0) {
    return <EmptyState icon={<ClipboardList size={28} />} message={emptyMessage} />;
  }
  return (
    <Stack gap="md">
      {reservations.map((r) => (
        <ReservationCard
          key={r.id}
          reservation={r}
          perspective={perspective}
          busyAction={busy?.id === r.id ? busy.action : null}
          onShowQr={onShowQr}
          onConfirm={onConfirm}
          onReject={onReject}
          onCancel={onCancel}
          onPickup={onPickup}
          onReview={onReview}
        />
      ))}
    </Stack>
  );
};
