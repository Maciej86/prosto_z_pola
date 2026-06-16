import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import type { Reservation, ReservationStatus } from '../../../types/models';
import {
  cancelReservation,
  confirmReservation,
  fulfillReservation,
  listIncomingReservations,
  listMyReservations,
  rejectReservation,
  type ReservationStatusFilter,
} from '../../../api/reservations';
import { ApiError, type ApiEnvelope } from '../../../api/client';
import { useRole } from '../../../core/auth/useRole';
import { usePaginatedList } from '../../../hooks/usePaginatedList';

export type ConfirmKind = 'reject' | 'cancel';
export interface ConfirmTarget {
  reservation: Reservation;
  kind: ConfirmKind;
}

/** Akcja w toku na danej rezerwacji — spinner pokazujemy TYLKO na przycisku tej akcji. */
export type ReservationAction = 'confirm' | 'reject' | 'cancel' | 'pickup';
/** Która rezerwacja i która akcja jest właśnie wykonywana (blokuje przyciski karty). */
export interface BusyState {
  id: number;
  action: ReservationAction;
}

/**
 * Logika rezerwacji na realnym API z paginacją kursorową. Rolnik ma dwie listy: `incoming`
 * (zgłoszenia od klientów) i `mine` (własne zakupy); klient tylko `mine`. Każda lista to
 * `usePaginatedList` z WŁASNYM filtrem statusu — zmiana filtra re-inicjuje stronę (zależność
 * `fetchPage`). `busy` trzyma { id, action }, by spinner trafiał tylko na właściwy przycisk.
 */
export const useReservations = ({ pageSize = 15 }: { pageSize?: number } = {}) => {
  const { t } = useTranslation();
  const { isFarmer } = useRole();

  const [incomingFilter, setIncomingFilter] = useState<ReservationStatusFilter>('all');
  const [mineFilter, setMineFilter] = useState<ReservationStatusFilter>('all');

  const fetchIncoming = useCallback(
    (cursor?: string) => listIncomingReservations(cursor, pageSize, incomingFilter),
    [pageSize, incomingFilter],
  );
  const fetchMine = useCallback(
    (cursor?: string) => listMyReservations(cursor, pageSize, mineFilter),
    [pageSize, mineFilter],
  );

  const incoming = usePaginatedList<Reservation>(fetchIncoming, { enabled: isFarmer });
  const mine = usePaginatedList<Reservation>(fetchMine);

  const loading = incoming.loading || mine.loading;
  const [busy, setBusy] = useState<BusyState | null>(null);
  const [qrReservation, setQrReservation] = useState<Reservation | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);

  // `patch` z obu list jest stabilne (useCallback w hooku); wyciągamy do zmiennych, by
  // zależeć od nich, a nie od całych obiektów `incoming`/`mine` (te są tworzone co render).
  const { patch: patchIncoming } = incoming;
  const { patch: patchMine } = mine;
  const patchStatus = useCallback(
    (id: number, status: ReservationStatus) => {
      const map = (l: Reservation[]) => l.map((r) => (r.id === id ? { ...r, status } : r));
      patchIncoming(map);
      patchMine(map);
    },
    [patchIncoming, patchMine],
  );

  const runAction = useCallback(
    async (
      id: number,
      action: ReservationAction,
      call: () => Promise<ApiEnvelope<null>>,
      newStatus: ReservationStatus,
    ) => {
      setBusy({ id, action });
      try {
        const env = await call();
        patchStatus(id, newStatus);
        notifications.show({ color: 'green', message: t(env.message as never) });
      } catch (e) {
        notifications.show({
          color: 'red',
          message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
        });
      } finally {
        setBusy(null);
      }
    },
    [patchStatus, t],
  );

  const confirm = useCallback(
    (id: number) => runAction(id, 'confirm', () => confirmReservation(id), 'confirmed'),
    [runAction],
  );

  const pickup = useCallback(
    (id: number) => {
      const r = incoming.items.find((x) => x.id === id);
      if (r) void runAction(id, 'pickup', () => fulfillReservation(r.code), 'fulfilled');
    },
    [incoming.items, runAction],
  );

  const openConfirm = useCallback(
    (kind: ConfirmKind) => (id: number) => {
      const reservation = [...incoming.items, ...mine.items].find((r) => r.id === id);
      if (reservation) setConfirmTarget({ reservation, kind });
    },
    [incoming.items, mine.items],
  );
  const requestReject = useCallback((id: number) => openConfirm('reject')(id), [openConfirm]);
  const requestCancel = useCallback((id: number) => openConfirm('cancel')(id), [openConfirm]);
  const dismissConfirm = useCallback(() => setConfirmTarget(null), []);
  const runConfirm = useCallback(async () => {
    if (!confirmTarget) return;
    const { reservation, kind } = confirmTarget;
    if (kind === 'reject')
      await runAction(reservation.id, 'reject', () => rejectReservation(reservation.id), 'rejected');
    else await runAction(reservation.id, 'cancel', () => cancelReservation(reservation.id), 'cancelled');
    setConfirmTarget(null);
  }, [confirmTarget, runAction]);

  const openQr = useCallback((r: Reservation) => setQrReservation(r), []);
  const closeQr = useCallback(() => setQrReservation(null), []);

  return {
    isFarmer,
    incoming,
    mine,
    incomingFilter,
    setIncomingFilter,
    mineFilter,
    setMineFilter,
    loading,
    busy,
    qrReservation,
    openQr,
    closeQr,
    confirm,
    requestReject,
    requestCancel,
    dismissConfirm,
    runConfirm,
    confirmTarget,
    pickup,
  };
};
