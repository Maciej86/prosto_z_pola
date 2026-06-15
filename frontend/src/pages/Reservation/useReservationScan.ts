import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import type { Reservation } from '../../types/models';
import { getReservationByCode, fulfillReservation } from '../../api/reservations';
import { ApiError } from '../../api/client';

/**
 * Logika strony skanu QR (`/r/:token`). Podgląd rezerwacji po tajnym kodzie jest
 * publiczny; potwierdzenie odbioru woła API i wymaga zalogowanego rolnika-właściciela
 * (inaczej backend zwróci błąd, który pokazujemy w powiadomieniu).
 */
export const useReservationScan = () => {
  const { t } = useTranslation();
  const { token } = useParams<{ token: string }>();
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = token ? await getReservationByCode(token) : null;
        if (!cancelled) setReservation(data);
      } catch {
        // 404 / brak kodu → traktujemy jak „nie znaleziono" (widok pokaże komunikat).
        if (!cancelled) setReservation(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const confirmPickup = useCallback(async () => {
    if (!reservation) return;
    setConfirming(true);
    try {
      await fulfillReservation(reservation.code);
      setReservation((r) => (r ? { ...r, status: 'fulfilled' } : r));
      notifications.show({ color: 'green', message: t('api.reservations.fulfilled') });
    } catch (e) {
      notifications.show({ color: 'red', message: t((e instanceof ApiError ? e.message : 'api.server.error') as never) });
    } finally {
      setConfirming(false);
    }
  }, [reservation, t]);

  return { reservation, loading, confirming, confirmPickup };
};
