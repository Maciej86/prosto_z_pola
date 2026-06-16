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
} from '../../../api/reservations';
import { ApiError, type ApiEnvelope } from '../../../api/client';
import { useRole } from '../../../core/auth/useRole';
import { usePaginatedList } from '../shared/usePaginatedList';

export type ConfirmKind = 'reject' | 'cancel';
export interface ConfirmTarget {
  reservation: Reservation;
  kind: ConfirmKind;
}

/**
 * Logika rezerwacji na realnym API z paginacją kursorową. Rolnik ma dwie listy: `incoming`
 * (zgłoszenia od klientów) i `mine` (własne zakupy); klient tylko `mine`. Każda lista to
 * `usePaginatedList` (items/hasMore/loadMore/loadingMore + `patch` do optymistycznych zmian
 * statusu). `pageSize` parametryzowalny — Przegląd używa małej strony do podglądu.
 */
export const useReservations = ({ pageSize = 15 }: { pageSize?: number } = {}) => {
  const { t } = useTranslation();
  const { isFarmer } = useRole();

  const fetchIncoming = useCallback(
    (cursor?: string) => listIncomingReservations(cursor, pageSize),
    [pageSize],
  );
  const fetchMine = useCallback(
    (cursor?: string) => listMyReservations(cursor, pageSize),
    [pageSize],
  );

  const incoming = usePaginatedList<Reservation>(fetchIncoming, { enabled: isFarmer });
  const mine = usePaginatedList<Reservation>(fetchMine);

  const loading = incoming.loading || mine.loading;
  const [busyId, setBusyId] = useState<number | null>(null);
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
    async (id: number, call: () => Promise<ApiEnvelope<null>>, newStatus: ReservationStatus) => {
      setBusyId(id);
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
        setBusyId(null);
      }
    },
    [patchStatus, t],
  );

  const confirm = useCallback(
    (id: number) => runAction(id, () => confirmReservation(id), 'confirmed'),
    [runAction],
  );

  const pickup = useCallback(
    (id: number) => {
      const r = incoming.items.find((x) => x.id === id);
      if (r) void runAction(id, () => fulfillReservation(r.code), 'fulfilled');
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
      await runAction(reservation.id, () => rejectReservation(reservation.id), 'rejected');
    else await runAction(reservation.id, () => cancelReservation(reservation.id), 'cancelled');
    setConfirmTarget(null);
  }, [confirmTarget, runAction]);

  const openQr = useCallback((r: Reservation) => setQrReservation(r), []);
  const closeQr = useCallback(() => setQrReservation(null), []);

  return {
    isFarmer,
    incoming,
    mine,
    loading,
    busyId,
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
