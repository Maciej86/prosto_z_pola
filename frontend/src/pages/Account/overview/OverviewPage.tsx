import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, Group, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { ShoppingBasket, ClipboardList, ThumbsUp, ArrowRight } from 'lucide-react';
import { useReservations } from '../reservations/useReservations';
import { OverviewStatCard } from './OverviewStatCard';
import { ThumbsScore } from '../shared/ThumbsScore';
import { ReservationList } from '../reservations/ReservationList';
import { ReservationQrModal } from '../reservations/ReservationQrModal';
import { ReservationConfirmModal } from '../reservations/ReservationConfirmModal';
import { FarmerReviewModal } from '../reviews/FarmerReviewModal';
import { useFarmerReview } from '../reviews/useFarmerReview';
import { ListLoader } from '../shared/ListStates';
import { useAccountStats } from '../AccountStatsContext';

const RECENT_LIMIT = 5;

/**
 * Pulpit startowy. Rolnik: karty statystyk + najnowsze rezerwacje OD klientów.
 * Klient: tylko jego najnowsze rezerwacje. W obu max 5 + „Zobacz więcej".
 */
export const OverviewPage = () => {
  const { t } = useTranslation();
  const res = useReservations({ pageSize: 6 });
  const review = useFarmerReview();
  const stats = useAccountStats();
  // Pulpit: rolnik widzi najnowsze zgłoszenia od klientów, klient — własne rezerwacje.
  // Mała strona (6) — pokazujemy 5, a link „zobacz wszystkie" gdy jest więcej.
  const list = res.isFarmer ? res.incoming : res.mine;
  const recent = list.items.slice(0, RECENT_LIMIT);
  const showSeeMore = list.items.length > RECENT_LIMIT || list.hasMore;

  const totalReviews = stats.reviewsUp + stats.reviewsDown;
  const reputationLabel =
    totalReviews === 0
      ? t('account.overview.reputationEmpty')
      : `${Math.round((stats.reviewsUp / totalReviews) * 100)}%`;
  const cards = [
    { icon: ShoppingBasket, label: t('account.overview.cards.offers'), value: String(stats.activeOffers), sub: null },
    { icon: ClipboardList, label: t('account.overview.cards.reservations'), value: String(stats.pendingReservations), sub: null },
    {
      icon: ThumbsUp,
      label: t('account.overview.cards.reputation'),
      value: reputationLabel,
      sub: <ThumbsScore up={stats.reviewsUp} down={stats.reviewsDown} />,
    },
  ];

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

      {/* Karty-skróty rolnika na górze (realne dane; szkielet w trakcie ładowania). */}
      {res.isFarmer && (
        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          {cards.map((card) => (
            <OverviewStatCard
              key={card.label}
              icon={card.icon}
              label={card.label}
              value={card.value}
              sub={card.sub}
              loading={stats.loading}
            />
          ))}
        </SimpleGrid>
      )}

      {/* Najnowsze rezerwacje. */}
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
            busy={res.busy}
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

      <ReservationQrModal reservation={res.qrReservation} onClose={res.closeQr} />
      <ReservationConfirmModal
        target={res.confirmTarget}
        busy={res.busy?.id === res.confirmTarget?.reservation.id}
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
