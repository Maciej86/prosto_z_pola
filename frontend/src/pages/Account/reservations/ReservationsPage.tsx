import { useTranslation } from 'react-i18next';
import { Stack, Text, Title } from '@mantine/core';
import { useReservations } from './useReservations';
import { ReservationList } from './ReservationList';
import { ReservationQrModal } from './ReservationQrModal';
import { ReservationConfirmModal } from './ReservationConfirmModal';
import { FarmerReviewModal } from '../reviews/FarmerReviewModal';
import { useFarmerReview } from '../reviews/useFarmerReview';
import { ListLoader } from '../shared/ListStates';

/**
 * Rezerwacje (`/konto/rezerwacje`). Rolnik: zgłoszenia OD klientów z akcjami
 * (potwierdź/odrzuć/odbiór). Klient: własne rezerwacje z podglądem kodu QR.
 */
export const ReservationsPage = () => {
  const { t } = useTranslation();
  const res = useReservations();
  const review = useFarmerReview();

  return (
    <Stack gap="lg" maw={760}>
      <div>
        <Title order={2} c="forest.9">
          {t('account.reservations.title')}
        </Title>
        <Text c="dimmed" mt={4}>
          {res.isFarmer
            ? t('account.reservations.lead')
            : t('account.reservations.leadCustomer')}
        </Text>
      </div>

      {res.loading ? (
        <ListLoader />
      ) : (
        <ReservationList
          reservations={res.reservations}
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
