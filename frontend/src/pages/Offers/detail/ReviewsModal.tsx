import { useTranslation } from 'react-i18next';
import { Center, Loader, Modal, Stack, Text } from '@mantine/core';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import { ReviewCard } from '../../Account/reviews/ReviewCard';
import { LoadMoreButton } from '../../../components/LoadMoreButton';
import { ReportButton } from '../../../components/report/ReportButton';
import type { Page, Review } from '../../../types/models';
import { forestModalHeaderStyles } from '../../../components/forestModalStyles';

/**
 * Lista opinii — w osobnym komponencie, montowanym dopiero gdy modal otwarty
 * (`{opened && <ReviewsModalBody/>}`), żeby `usePaginatedList` pobierał pierwszą
 * stronę dopiero po kliknięciu „Czytaj opinie", a nie przy każdym otwarciu oferty.
 */
const ReviewsModalBody = ({
  fetchPage,
}: {
  fetchPage: (cursor?: string) => Promise<Page<Review>>;
}) => {
  const { t } = useTranslation();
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
        <Stack key={r.id} gap={4}>
          <ReviewCard review={r} perspective="aboutMe" />
          <ReportButton contentType="review" contentId={r.id} ownerId={r.authorId} />
        </Stack>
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
  fetchPage,
  sellerName,
  opened,
  onClose,
}: {
  fetchPage: (cursor?: string) => Promise<Page<Review>>;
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
      {opened && <ReviewsModalBody fetchPage={fetchPage} />}
    </Modal>
  );
};
