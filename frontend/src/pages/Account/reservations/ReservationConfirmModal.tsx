import { useTranslation } from 'react-i18next';
import { Button, Group, Modal, Text } from '@mantine/core';
import type { ConfirmTarget } from './useReservations';
import { formatReservationQty } from './reservationQty';

/**
 * Potwierdzenie nieodwracalnej akcji na rezerwacji:
 *  - `reject` — rolnik odrzuca zgłoszenie klienta,
 *  - `cancel` — klient wycofuje własną rezerwację.
 * Teksty dobierane wg `target.kind`. `busy` blokuje przyciski na czas żądania.
 */
export const ReservationConfirmModal = ({
  target,
  busy,
  onClose,
  onConfirm,
}: {
  target: ConfirmTarget | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) => {
  const { t } = useTranslation();
  const kind = target?.kind ?? 'reject';
  const r = target?.reservation;

  return (
    <Modal
      opened={target !== null}
      onClose={onClose}
      title={t(`account.reservations.confirmModal.${kind}.title` as never)}
      centered
      radius="lg"
      size="sm"
    >
      {r && (
        <Text fz="sm" c="dimmed">
          {t(`account.reservations.confirmModal.${kind}.body` as never, {
            qty: formatReservationQty(r, t),
            offer: r.offerTitle,
            customer: r.customerName,
            farm: r.farmName,
          })}
        </Text>
      )}
      <Group justify="flex-end" mt="lg">
        <Button variant="default" radius="xl" disabled={busy} onClick={onClose}>
          {t('account.reservations.confirmModal.dismiss')}
        </Button>
        <Button color="tomato" radius="xl" loading={busy} onClick={onConfirm}>
          {t(`account.reservations.confirmModal.${kind}.confirm` as never)}
        </Button>
      </Group>
    </Modal>
  );
};
