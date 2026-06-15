import { useTranslation } from 'react-i18next';
import { Modal, Stack, Text } from '@mantine/core';
import { QRCodeSVG } from 'qrcode.react';
import type { Reservation } from '../../../types/models';
import { reservationScanUrl } from './reservationScanUrl';
import { formatReservationQty } from './reservationQty';

/**
 * Modal z kodem QR rezerwacji — klient okazuje go rolnikowi przy odbiorze.
 * QR koduje adres `/r/:token`; rolnik skanuje aparatem i widzi podgląd rezerwacji.
 */
export const ReservationQrModal = ({
  reservation,
  onClose,
}: {
  reservation: Reservation | null;
  onClose: () => void;
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      opened={reservation !== null}
      onClose={onClose}
      centered
      size="sm"
      radius="lg"
      title={t('account.reservations.qr.title')}
    >
      {reservation && (
        <Stack align="center" gap="md" pb="xs">
          <Text fw={600} c="forest.9" ta="center" ff="'Fraunces', Georgia, serif">
            {reservation.offerTitle}
          </Text>
          <Text fz="sm" c="dimmed" ta="center" mt={-8}>
            {formatReservationQty(reservation, t)} · {reservation.farmName}
          </Text>

          {/* Ramka „biletu" wokół kodu — przerywana, na kremowym tle motywu. */}
          <div
            style={{
              padding: 18,
              borderRadius: 16,
              border: '2px dashed var(--mantine-color-forest-3)',
              background: 'var(--mantine-color-forest-0)',
            }}
          >
            <QRCodeSVG
              value={reservationScanUrl(reservation.code)}
              size={188}
              level="M"
              fgColor="#21402c"
              bgColor="transparent"
            />
          </div>

          <Text fz="sm" c="dimmed" ta="center" maw={260}>
            {t('account.reservations.qr.hint')}
          </Text>
        </Stack>
      )}
    </Modal>
  );
};
