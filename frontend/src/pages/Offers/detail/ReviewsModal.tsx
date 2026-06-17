import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Center, Loader, Modal, Stack, Text } from '@mantine/core';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import { getPublicOfferReviews } from '../../../api/offers';
import { ReviewCard } from '../../Account/reviews/ReviewCard';
import { LoadMoreButton } from '../../../components/LoadMoreButton';
import type { Review } from '../../../types/models';
import { forestModalHeaderStyles } from '../../../components/forestModalStyles';

/**
 * Lista opinii — w osobnym komponencie, montowanym dopiero gdy modal otwarty
 * (`{opened && <ReviewsModalBody/>}`), żeby `usePaginatedList` pobierał pierwszą
 * stronę dopiero po kliknięciu „Czytaj opinie", a nie przy każdym otwarciu oferty.
 */
const ReviewsModalBody = ({ offerId }: { offerId: number }) => {
  const { t } = useTranslation();
  const fetchPage = useCallback(
    (cursor?: string) => getPublicOfferReviews(offerId, cursor),
    [offerId],
  );
  const list = usePaginatedList<Review>(fetchPage);

  if (list.loading) {
    return (
      <Center py="xl">
        <Loader color="forest" />
      </Center>
    );
  }
  if (list.items.length === 0) {
    return (
      <Text c="dimmed" ta="center" py="xl">
        {t('offer.reviews.empty')}
      </Text>
    );
  }
  return (
    <Stack gap="sm">
      {list.items.map((r) => (
        <ReviewCard key={r.id} review={r} perspective="aboutMe" />
      ))}
      <LoadMoreButton
        hasMore={list.hasMore}
        loading={list.loadingMore}
        onClick={list.loadMore}
        label={t('browse.loadMore')}
      />
    </Stack>
  );
};

/** Modal z opiniami o sprzedawcy — na wierzchu profilu (zIndex), pełna wysokość ekranu. */
export const ReviewsModal = ({
  offerId,
  sellerName,
  opened,
  onClose,
}: {
  offerId: number;
  sellerName: string;
  opened: boolean;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t('offer.reviews.title', { name: sellerName })}
      centered
      size={560}
      radius={24}
      zIndex={300}
      overlayProps={{ blur: 3, backgroundOpacity: 0.5, color: '#20271f' }}
      styles={{
        ...forestModalHeaderStyles,
        content: {
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '90dvh',
          overflow: 'hidden',
        },
        body: { flex: 1, overflowY: 'auto', padding: 'var(--mantine-spacing-md)' },
      }}
    >
      {opened && <ReviewsModalBody offerId={offerId} />}
    </Modal>
  );
};
