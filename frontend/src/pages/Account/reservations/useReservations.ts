import { useCallback, useEffect, useState } from 'react';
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

/** Rodzaj nieodwracalnej akcji wymagającej potwierdzenia w modalu. */
export type ConfirmKind = 'reject' | 'cancel';
export interface ConfirmTarget {
  reservation: Reservation;
  kind: ConfirmKind;
}

/**
 * Logika rezerwacji na realnym API. Rolnik widzi zgłoszenia OD klientów (z akcjami),
 * klient — własne (z podglądem QR i wycofaniem). Akcje statusów zwracają kopertę bez
 * danych, więc po sukcesie ustawiamy znany docelowy status lokalnie (bez refetchu).
 */
export const useReservations = () => {
  const { t } = useTranslation();
  const { isFarmer } = useRole();
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [qrReservation, setQrReservation] = useState<Reservation | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);

  // `loading` startuje z useState(true); setState dopiero PO await (guard `cancelled`).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await (isFarmer ? listIncomingReservations() : listMyReservations());
        if (!cancelled) setReservations(data);
      } catch (e) {
        if (!cancelled)
          notifications.show({
            color: 'red',
            message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
          });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isFarmer, t]);

  // Wspólny przebieg akcji: blokuje kartę, woła API, po sukcesie ustawia docelowy
  // status w liście i pokazuje komunikat z koperty. Wołane ze zdarzeń → setState OK.
  const runAction = useCallback(
    async (id: number, call: () => Promise<ApiEnvelope<null>>, newStatus: ReservationStatus) => {
      setBusyId(id);
      try {
        const env = await call();
        setReservations((list) => list.map((r) => (r.id === id ? { ...r, status: newStatus } : r)));
        notifications.show({ color: 'green', message: t(env.message as never) });
      } catch (e) {
        notifications.show({ color: 'red', message: t((e instanceof ApiError ? e.message : 'api.server.error') as never) });
      } finally {
        setBusyId(null);
      }
    },
    [t],
  );

  const confirm = useCallback(
    (id: number) => runAction(id, () => confirmReservation(id), 'confirmed'),
    [runAction],
  );

  // „Oznacz odebrane" w panelu = potwierdzenie odbioru przez API po kodzie (jak skan QR).
  const pickup = useCallback(
    (id: number) => {
      const r = reservations.find((x) => x.id === id);
      if (r) void runAction(id, () => fulfillReservation(r.code), 'fulfilled');
    },
    [reservations, runAction],
  );

  // Odrzucenie (rolnik) i wycofanie (klient) są nieodwracalne → najpierw modal.
  const openConfirm = useCallback(
    (kind: ConfirmKind) => (id: number) => {
      const reservation = reservations.find((r) => r.id === id);
      if (reservation) setConfirmTarget({ reservation, kind });
    },
    [reservations],
  );
  const requestReject = useCallback((id: number) => openConfirm('reject')(id), [openConfirm]);
  const requestCancel = useCallback((id: number) => openConfirm('cancel')(id), [openConfirm]);
  const dismissConfirm = useCallback(() => setConfirmTarget(null), []);
  const runConfirm = useCallback(async () => {
    if (!confirmTarget) return;
    const { reservation, kind } = confirmTarget;
    if (kind === 'reject') await runAction(reservation.id, () => rejectReservation(reservation.id), 'rejected');
    else await runAction(reservation.id, () => cancelReservation(reservation.id), 'cancelled');
    setConfirmTarget(null);
  }, [confirmTarget, runAction]);

  const openQr = useCallback((r: Reservation) => setQrReservation(r), []);
  const closeQr = useCallback(() => setQrReservation(null), []);

  return {
    isFarmer,
    reservations,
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
