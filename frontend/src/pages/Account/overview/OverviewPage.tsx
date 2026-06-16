import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, Card, Group, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { ShoppingBasket, ClipboardList, ThumbsUp, ArrowRight } from 'lucide-react';
import { useReservations } from '../reservations/useReservations';
import { ReservationList } from '../reservations/ReservationList';
import { ReservationQrModal } from '../reservations/ReservationQrModal';
import { ReservationConfirmModal } from '../reservations/ReservationConfirmModal';
import { FarmerReviewModal } from '../reviews/FarmerReviewModal';
import { useFarmerReview } from '../reviews/useFarmerReview';
import { ListLoader } from '../shared/ListStates';

/** Karty-skróty rolnika (aktywne oferty / rezerwacje / reputacja) — wartości placeholder. */
const farmerCards = [
  { icon: ShoppingBasket, labelKey: 'account.overview.cards.offers' },
  { icon: ClipboardList, labelKey: 'account.overview.cards.reservations' },
  { icon: ThumbsUp, labelKey: 'account.overview.cards.reputation' },
] as const;

const RECENT_LIMIT = 5;

/**
 * Pulpit startowy. Rolnik: karty statystyk + najnowsze rezerwacje OD klientów.
 * Klient: tylko jego najnowsze rezerwacje. W obu max 5 + „Zobacz więcej".
 */
export const OverviewPage = () => {
  const { t } = useTranslation();
  const res = useReservations({ pageSize: 6 });
  const review = useFarmerReview();
  // Pulpit: rolnik widzi najnowsze zgłoszenia od klientów, klient — własne rezerwacje.
  // Mała strona (6) — pokazujemy 5, a link „zobacz wszystkie" gdy jest więcej.
  const list = res.isFarmer ? res.incoming : res.mine;
  const recent = list.items.slice(0, RECENT_LIMIT);
  const showSeeMore = list.items.length > RECENT_LIMIT || list.hasMore;

  return (
    <Stack gap="xl" maw={760}>
      <div>
        <Title order={2} c="forest.9">
          {t('account.overview.title')}
        </Title>
        <Text c="dimmed" mt={4}>
          {t('account.overview.lead')}
        </Text>
      </div>

      {/* Najnowsze rezerwacje na samej górze (w obu panelach). */}
      <Stack gap="md">
        <Group justify="space-between" align="center">
          <Title order={3} c="forest.9">
            {t('account.overview.recentReservations')}
          </Title>
          {showSeeMore && (
            <Button
              component={Link}
              to="/konto/rezerwacje"
              variant="subtle"
              color="forest"
              size="compact-sm"
              rightSection={<ArrowRight size={15} />}
            >
              {t('account.overview.seeMore')}
            </Button>
          )}
        </Group>

        {res.loading ? (
          <ListLoader />
        ) : (
          <ReservationList
            reservations={recent}
            perspective={res.isFarmer ? 'farmer' : 'customer'}
            busyId={res.busyId}
            emptyMessage={
              res.isFarmer
                ? t('account.reservations.empty.farmer')
                : t('account.reservations.empty.customer')
            }
            onShowQr={res.openQr}
            onConfirm={res.confirm}
            onReject={res.requestReject}
            onCancel={res.requestCancel}
            onPickup={res.pickup}
            onReview={(r) => review.open({ farmerId: r.farmerId, farmName: r.farmName ?? '' })}
          />
        )}
      </Stack>

      {/* Karty-skróty rolnika pod rezerwacjami (placeholdery — „zostają jak są"). */}
      {res.isFarmer && (
        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          {farmerCards.map((card) => {
            const Icon = card.icon;
            return (
              <Card key={card.labelKey} withBorder radius="lg" padding="lg">
                <Stack gap={6}>
                  <Icon size={22} color="var(--mantine-color-forest-6)" />
                  <Text fz={28} fw={700} c="forest.9">
                    —
                  </Text>
                  <Text fz="sm" c="dimmed">
                    {t(card.labelKey)}
                  </Text>
                </Stack>
              </Card>
            );
          })}
        </SimpleGrid>
      )}

      <ReservationQrModal reservation={res.qrReservation} onClose={res.closeQr} />
      <ReservationConfirmModal
        target={res.confirmTarget}
        busy={res.busyId === res.confirmTarget?.reservation.id}
        onClose={res.dismissConfirm}
        onConfirm={() => void res.runConfirm()}
      />
      <FarmerReviewModal
        target={review.target}
        loading={review.loading}
        editing={review.editing}
        verdict={review.verdict}
        onVerdictChange={review.setVerdict}
        comment={review.comment}
        onCommentChange={review.setComment}
        submitting={review.submitting}
        onClose={review.close}
        onSubmit={() => void review.submit()}
      />
    </Stack>
  );
};
