import { useTranslation } from 'react-i18next';
import { Stack, Tabs, Text, Title } from '@mantine/core';
import { MessageSquareOff } from 'lucide-react';
import type { Review } from '../../../types/models';
import { useReviews } from './useReviews';
import { ReviewCard } from './ReviewCard';
import { ListLoader, EmptyState } from '../shared/ListStates';
import { LoadMoreButton } from '../shared/LoadMoreButton';

const ReviewList = ({
  reviews,
  perspective,
  emptyMessage,
}: {
  reviews: Review[];
  perspective: 'aboutMe' | 'byMe';
  emptyMessage: string;
}) => {
  if (reviews.length === 0) {
    return <EmptyState icon={<MessageSquareOff size={28} />} message={emptyMessage} />;
  }
  return (
    <Stack gap="md">
      {reviews.map((r) => (
        <ReviewCard key={r.id} review={r} perspective={perspective} />
      ))}
    </Stack>
  );
};

/**
 * Opinie (`/konto/opinie`). Rolnik: dwie zakładki (o mnie / napisane przeze mnie).
 * Klient: jedna lista (napisane przeze mnie). Sort: najnowsza na górze.
 */
export const ReviewsPage = () => {
  const { t } = useTranslation();
  const { isFarmer, aboutMe, byMe, loading } = useReviews();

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
          />
          <LoadMoreButton
            hasMore={byMe.hasMore}
            loading={byMe.loadingMore}
            onClick={byMe.loadMore}
            label={t('account.reviews.loadMore')}
          />
        </>
      )}
    </Stack>
  );
};
