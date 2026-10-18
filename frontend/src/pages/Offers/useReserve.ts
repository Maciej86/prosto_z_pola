import { useCallback, useMemo, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import type { PublicOffer } from '../../types/models';
import { createReservation } from '../../api/reservations';
import { track } from '../../core/analytics/track';
import { ApiError } from '../../api/client';
import { useAuthGate } from '../../hooks/useAuthGate';

/** Ilość jest „dobra" tylko jako dodatnia liczba (pole może być chwilowo puste = `''`). */
const isPos = (q: number | ''): q is number => typeof q === 'number' && q > 0;

/**
 * Logika rezerwacji z katalogu (realne API). Rezerwować mogą tylko zalogowani —
 * anonima kierujemy na logowanie. Gdy oferta ma oba sposoby odbioru, klient może
 * wybrać jeden lub OBA (część w skrzynce, część do samodzielnego zbioru) z osobnymi
 * ilościami → jedna rezerwacja z rozpiską.
 */
export const useReserve = () => {
  const { t } = useTranslation();
  const gate = useAuthGate();
  const [offer, setOffer] = useState<PublicOffer | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Stan dwóch sposobów odbioru: czy wybrany + ilość. Widoczność steruje oferta.
  // Ilość to `number | ''` — puste pole (gdy klient kasuje wartość, by wpisać nową)
  // nie jest wymuszane na 1; walidujemy przez „dodatnia liczba" (`isPos`).
  const [crateEnabled, setCrateEnabled] = useState(false);
  const [crateQty, setCrateQty] = useState<number | ''>(1);
  const [selfEnabled, setSelfEnabled] = useState(false);
  const [selfQty, setSelfQty] = useState<number | ''>(1);

  const methods = useMemo(
    () => ({
      hasCrate: offer?.pickupCrate ?? false,
      hasSelf: offer?.pickupSelfHarvest ?? false,
      both: (offer?.pickupCrate ?? false) && (offer?.pickupSelfHarvest ?? false),
    }),
    [offer],
  );

  const open = useCallback(
    (target: PublicOffer) => {
      gate.requireAuth(() => {
        // Domyślnie zaznaczamy „skrzynkę", jeśli dostępna; w innym razie samozbiór.
        // Przy ofercie z obydwoma — start z jednym sposobem, drugi klient może dołączyć.
        setCrateEnabled(target.pickupCrate);
        setSelfEnabled(target.pickupSelfHarvest && !target.pickupCrate);
        setCrateQty(1);
        setSelfQty(1);
        setOffer(target);
      });
    },
    [gate],
  );

  const close = useCallback(() => setOffer(null), []);

  // Można wysłać, gdy wybrano przynajmniej jeden sposób z dodatnią ilością.
  const canSubmit =
    (methods.hasCrate && crateEnabled && isPos(crateQty)) ||
    (methods.hasSelf && selfEnabled && isPos(selfQty));

  const submit = useCallback(async () => {
    if (!offer || !canSubmit) return;
    setSubmitting(true);
    try {
      const env = await createReservation({
        offerId: offer.id,
        qtyCrate: methods.hasCrate && crateEnabled && isPos(crateQty) ? crateQty : null,
        qtySelfHarvest: methods.hasSelf && selfEnabled && isPos(selfQty) ? selfQty : null,
      });
      track('reservation_created', {
        crate: methods.hasCrate && crateEnabled && isPos(crateQty),
        selfHarvest: methods.hasSelf && selfEnabled && isPos(selfQty),
      });
      notifications.show({ color: 'green', message: t(env.message as never) });
      setOffer(null);
    } catch (e) {
      notifications.show({ color: 'red', message: t((e instanceof ApiError ? e.message : 'api.server.error') as never) });
    } finally {
      setSubmitting(false);
    }
  }, [offer, canSubmit, methods, crateEnabled, crateQty, selfEnabled, selfQty, t]);

  return {
    offer,
    methods,
    crate: { enabled: crateEnabled, setEnabled: setCrateEnabled, qty: crateQty, setQty: setCrateQty },
    self: { enabled: selfEnabled, setEnabled: setSelfEnabled, qty: selfQty, setQty: setSelfQty },
    canSubmit,
    submitting,
    open,
    close,
    submit,
    authGate: gate,
  };
};
