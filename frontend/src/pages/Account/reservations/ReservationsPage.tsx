import { useTranslation } from 'react-i18next';
import { Stack, Tabs, Text, Title } from '@mantine/core';
import { useReservations } from './useReservations';
import { ReservationList } from './ReservationList';
import { ReservationQrModal } from './ReservationQrModal';
import { ReservationConfirmModal } from './ReservationConfirmModal';
import { FarmerReviewModal } from '../reviews/FarmerReviewModal';
import { useFarmerReview } from '../reviews/useFarmerReview';
import { ListLoader } from '../shared/ListStates';
import { LoadMoreButton } from '../../../components/LoadMoreButton';
import { ReservationStatusSelect } from './ReservationStatusSelect';

/**
 * Rezerwacje (`/konto/rezerwacje`). Rolnik: dwie zakładki — „Przychodzące" (od klientów,
 * z potwierdź/odrzuć/odbiór) i „Moje zakupy" (u innych, z QR/wycofaniem/opinią). Klient:
 * jedna lista własnych rezerwacji.
 */
export const ReservationsPage = () => {
  const { t } = useTranslation();
  const res = useReservations();
  const review = useFarmerReview();

  // Lista własnych zakupów (perspektywa kupującego) — dla klienta i dla rolnika-kupującego.
  const purchasesList = (
    <>
      <ReservationStatusSelect value={res.mineFilter} onChange={res.setMineFilter} />
      <ReservationList
        reservations={res.mine.items}
        perspective="customer"
        busy={res.busy}
        emptyMessage={t('account.reservations.empty.customer')}
        onShowQr={res.openQr}
        onCancel={res.requestCancel}
        onReview={(r) => review.open({ farmerId: r.farmerId, farmName: r.farmName ?? '' })}
      />
      <LoadMoreButton
        hasMore={res.mine.hasMore}
        loading={res.mine.loadingMore}
        onClick={res.mine.loadMore}
        label={t('account.reservations.loadMore')}
      />
    </>
  );

  // Lista zgłoszeń od klientów (perspektywa sprzedawcy) — tylko rolnik.
  const incomingList = (
    <>
      <ReservationStatusSelect value={res.incomingFilter} onChange={res.setIncomingFilter} />
      <ReservationList
        reservations={res.incoming.items}
        perspective="farmer"
        busy={res.busy}
        emptyMessage={t('account.reservations.empty.farmer')}
        onConfirm={res.confirm}
        onReject={res.requestReject}
        onPickup={res.pickup}
      />
      <LoadMoreButton
        hasMore={res.incoming.hasMore}
        loading={res.incoming.loadingMore}
        onClick={res.incoming.loadMore}
        label={t('account.reservations.loadMore')}
      />
    </>
  );

  return (
    <Stack gap="lg" maw={760}>
      <div>
        <Title order={2} c="forest.9">
          {t('account.reservations.title')}
        </Title>
        <Text c="dimmed" mt={4}>
          {res.isFarmer ? t('account.reservations.lead') : t('account.reservations.leadCustomer')}
        </Text>
      </div>

      {res.loading ? (
        <ListLoader />
      ) : res.isFarmer ? (
        <Tabs defaultValue="incoming" color="forest" keepMounted={false}>
          <Tabs.List mb="md">
            <Tabs.Tab value="incoming">{t('account.reservations.tabs.incoming')}</Tabs.Tab>
            <Tabs.Tab value="purchases">{t('account.reservations.tabs.purchases')}</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="incoming">{incomingList}</Tabs.Panel>
          <Tabs.Panel value="purchases">{purchasesList}</Tabs.Panel>
        </Tabs>
      ) : (
        purchasesList
      )}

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
