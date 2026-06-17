import { useTranslation } from 'react-i18next';
import { Button, Group, Modal, Stack, Text } from '@mantine/core';
import { Sprout } from 'lucide-react';
import type { Reservation } from '../../../types/models';
import { LocationMap } from '../../../components/LocationMap';

/**
 * Pełnoekranowy podgląd lokalizacji odbioru: ~2/3 mapa, ~1/3 panel info (towar + gospodarstwo +
 * adres) z DUŻYM „Zamknij" (żeby nie klikać Wstecz). Otwarty gdy `reservation !== null` i ma pinezkę.
 */
export const ReservationMapModal = ({
  reservation,
  onClose,
}: {
  reservation: Reservation | null;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const hasPin = reservation?.lat != null && reservation?.lng != null;
  return (
    <Modal
      opened={reservation !== null && hasPin}
      onClose={onClose}
      fullScreen
      withCloseButton={false}
      padding={0}
      radius={0}
      styles={{ body: { height: '100vh', display: 'flex', flexDirection: 'column' } }}
    >
      {reservation && reservation.lat != null && reservation.lng != null && (
        <>
          <div style={{ flex: 2, minHeight: 0 }}>
            <LocationMap lat={reservation.lat} lng={reservation.lng} />
          </div>
          <Stack style={{ flex: 1, minHeight: 0 }} justify="space-between" gap="sm" p="lg">
            <div>
              <Text ff="'Fraunces', Georgia, serif" fz={22} fw={600} c="forest.9">
                {reservation.offerTitle}
              </Text>
              {reservation.farmName && (
                <Group gap={6} c="dimmed" mt={4} wrap="nowrap">
                  <Sprout size={16} />
                  <Text fz="sm">{reservation.farmName}</Text>
                </Group>
              )}
              {(reservation.address || reservation.directions) && (
                <Text fz="sm" c="dimmed" mt="xs">
                  {[reservation.address, reservation.directions].filter(Boolean).join(' · ')}
                </Text>
              )}
            </div>
            <Button size="lg" color="forest.8" radius="xl" fullWidth onClick={onClose}>
              {t('account.reservations.map.close')}
            </Button>
          </Stack>
        </>
      )}
    </Modal>
  );
};
