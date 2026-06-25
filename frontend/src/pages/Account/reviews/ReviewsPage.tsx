import { useTranslation } from 'react-i18next';
import { Group, Select, Stack, Tabs, Text, Title } from '@mantine/core';
import { MessageSquareOff } from 'lucide-react';
import type { Review } from '../../../types/models';
import { useReviews } from './useReviews';
import { useFarmerReview } from './useFarmerReview';
import { ReviewCard } from './ReviewCard';
import { FarmerReviewModal } from './FarmerReviewModal';
import { ListLoader, EmptyState } from '../shared/ListStates';
import { LoadMoreButton } from '../../../components/LoadMoreButton';
import { ThumbsScore } from '../shared/ThumbsScore';
import { useAccountStats } from '../AccountStatsContext';
import type { ReviewFilter } from '../../../api/reviews';

const ReviewList = ({
  reviews,
  perspective,
  emptyMessage,
  onEdit,
}: {
  reviews: Review[];
  perspective: 'aboutMe' | 'byMe';
  emptyMessage: string;
  onEdit?: (target: { farmerId: number; farmName: string }) => void;
}) => {
  if (reviews.length === 0) {
    return <EmptyState icon={<MessageSquareOff size={28} />} message={emptyMessage} />;
  }
  return (
    <Stack gap="md">
      {reviews.map((r) => (
        <ReviewCard key={r.id} review={r} perspective={perspective} onEdit={onEdit} />
      ))}
    </Stack>
  );
};

const AboutStatsBar = ({
  up,
  down,
  filter,
  onFilter,
}: {
  up: number;
  down: number;
  filter: ReviewFilter;
  onFilter: (f: ReviewFilter) => void;
}) => {
  const { t } = useTranslation();
  const total = up + down;
  return (
    <Group justify="space-between" align="center" wrap="wrap" gap="sm" mb="md">
      <Group gap="md" wrap="nowrap">
        <Text fw={600} c="forest.9">
          {total === 0
            ? t('account.reviews.stats.noReviews')
            : t('account.reviews.stats.positivePercent', { percent: Math.round((up / total) * 100) })}
        </Text>
        <ThumbsScore up={up} down={down} />
      </Group>
      <Select
        size="sm"
        allowDeselect={false}
        value={filter}
        onChange={(v) => onFilter((v as ReviewFilter) ?? 'all')}
        data={[
          { value: 'all', label: t('account.reviews.filter.all') },
          { value: 'positive', label: t('account.reviews.filter.positive') },
          { value: 'negative', label: t('account.reviews.filter.negative') },
        ]}
      />
    </Group>
  );
};

/**
 * Opinie (`/konto/opinie`). Rolnik: dwie zakładki (o mnie / napisane przeze mnie).
 * Klient: jedna lista (napisane przeze mnie). Sort: najnowsza na górze.
 */
export const ReviewsPage = () => {
  const { t } = useTranslation();
  const { isFarmer, aboutMe, byMe, loading, aboutFilter, setAboutFilter, reloadByMe } = useReviews();
  const review = useFarmerReview(reloadByMe);
  const stats = useAccountStats();

  return (
    <Stack gap="lg" maw={760}>
      <div>
        <Title order={2} c="forest.9">
          {t('account.reviews.title')}
        </Title>
        <Text c="dimmed" mt={4}>
          {t('account.reviews.lead')}
        </Text>
      </div>

      {loading ? (
        <ListLoader />
      ) : isFarmer ? (
        <Tabs defaultValue="aboutMe" color="forest" keepMounted={false}>
          <Tabs.List mb="md">
            <Tabs.Tab value="aboutMe">{t('account.reviews.tabs.aboutMe')}</Tabs.Tab>
            <Tabs.Tab value="byMe">{t('account.reviews.tabs.byMe')}</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="aboutMe">
            <AboutStatsBar
              up={stats.reviewsUp}
              down={stats.reviewsDown}
              filter={aboutFilter}
              onFilter={setAboutFilter}
            />
            <ReviewList
              reviews={aboutMe.items}
              perspective="aboutMe"
              emptyMessage={t('account.reviews.empty.aboutMe')}
            />
            <LoadMoreButton
              hasMore={aboutMe.hasMore}
              loading={aboutMe.loadingMore}
              onClick={aboutMe.loadMore}
              label={t('account.reviews.loadMore')}
            />
          </Tabs.Panel>
          <Tabs.Panel value="byMe">
            <ReviewList
              reviews={byMe.items}
              perspective="byMe"
              emptyMessage={t('account.reviews.empty.byMe')}
              onEdit={review.open}
            />
            <LoadMoreButton
              hasMore={byMe.hasMore}
              loading={byMe.loadingMore}
              onClick={byMe.loadMore}
              label={t('account.reviews.loadMore')}
            />
          </Tabs.Panel>
        </Tabs>
      ) : (
        <>
          <ReviewList
            reviews={byMe.items}
            perspective="byMe"
            emptyMessage={t('account.reviews.empty.byMe')}
            onEdit={review.open}
          />
          <LoadMoreButton
            hasMore={byMe.hasMore}
            loading={byMe.loadingMore}
            onClick={byMe.loadMore}
            label={t('account.reviews.loadMore')}
          />
        </>
      )}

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
