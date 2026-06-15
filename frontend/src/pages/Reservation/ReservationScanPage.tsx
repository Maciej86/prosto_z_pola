import { useTranslation } from 'react-i18next';
import { Badge, Button, Card, Center, Divider, Group, Loader, Stack, Text } from '@mantine/core';
import { CheckCircle2, PackageCheck, Sprout, User } from 'lucide-react';
import { Logo } from '../../components/Logo';
import { useReservationScan } from './useReservationScan';
import { RESERVATION_STATUS_META } from '../Account/reservations/reservationStatus';
import { formatDate } from '../../core/format/datetime';
import { formatReservationQty } from '../Account/reservations/reservationQty';

/**
 * Publiczna strona po zeskanowaniu kodu QR (`/r/:token`). Rolnik widzi co i ile jest
 * zarezerwowane oraz może potwierdzić odbiór. Dostęp chroni sam tajny token (bez
 * logowania) — nikt bez kodu nie trafi na konkretną rezerwację.
 */
export const ReservationScanPage = () => {
  const { t } = useTranslation();
  const { reservation: r, loading, confirming, confirmPickup } = useReservationScan();

  return (
    <Center mih="100dvh" bg="var(--mantine-color-forest-0)" p="md">
      <Stack w="100%" maw={420} gap="lg">
        <Center>
          <Logo size={52} />
        </Center>

        {loading ? (
          <Center py="xl">
            <Loader color="forest.6" />
          </Center>
        ) : !r ? (
          <Card withBorder radius="lg" padding="xl">
            <Text ta="center" c="dimmed">
              {t('reservationScan.notFound')}
            </Text>
          </Card>
        ) : (
          <Card withBorder radius="lg" padding="lg" shadow="sm">
            <Stack gap="md">
              <Group justify="space-between" align="center">
                <Text fz="sm" fw={600} c="dimmed" tt="uppercase">
                  {t('reservationScan.heading')}
                </Text>
                <Badge color={RESERVATION_STATUS_META[r.status].color} variant="light" radius="sm">
                  {t(RESERVATION_STATUS_META[r.status].labelKey as never)}
                </Badge>
              </Group>

              <div>
                <Text ff="'Fraunces', Georgia, serif" fz={22} fw={600} c="forest.9">
                  {r.offerTitle}
                </Text>
                <Text fz="xl" fw={700} c="forest.7" mt={4}>
                  {formatReservationQty(r, t)}
                </Text>
              </div>

              <Divider />

              <Stack gap={6}>
                <Group gap={8} c="dimmed">
                  <User size={15} />
                  <Text fz="sm">
                    {t('reservationScan.customer')}: {r.customerName}
                  </Text>
                </Group>
                <Group gap={8} c="dimmed">
                  <Sprout size={15} />
                  <Text fz="sm">{r.farmName}</Text>
                </Group>
                <Text fz="xs" c="dimmed">
                  {t('reservationScan.reservedOn')}: {formatDate(r.createdAt)}
                </Text>
              </Stack>

              {/* Potwierdzenie odbioru — sedno QR (klient pokazuje, rolnik skanuje). */}
              {r.status === 'fulfilled' ? (
                <Group gap={8} c="forest.7" justify="center" mt="xs">
                  <CheckCircle2 size={20} />
                  <Text fw={600}>{t('reservationScan.alreadyPickedUp')}</Text>
                </Group>
              ) : r.status === 'pending' || r.status === 'confirmed' ? (
                <Button
                  color="forest.8"
                  radius="xl"
                  size="md"
                  fullWidth
                  loading={confirming}
                  leftSection={<PackageCheck size={18} />}
                  onClick={() => void confirmPickup()}
                >
                  {t('reservationScan.confirmPickup')}
                </Button>
              ) : (
                <Text ta="center" fz="sm" c="dimmed">
                  {t('reservationScan.notCollectible')}
                </Text>
              )}
            </Stack>
          </Card>
        )}
      </Stack>
    </Center>
  );
};
