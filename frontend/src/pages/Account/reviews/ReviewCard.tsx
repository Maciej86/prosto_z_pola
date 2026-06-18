import { Card, Group, Stack, Text, ThemeIcon } from '@mantine/core';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Review } from '../../../types/models';
import { formatDate } from '../../../core/format/datetime';

/**
 * Karta opinii (kciuk góra/dół + komentarz). `perspective` decyduje, kogo
 * pokazujemy w nagłówku: na liście „o mnie" autora opinii, na liście „napisane
 * przeze mnie" — rolnika, którego opinia dotyczy.
 */
export const ReviewCard = ({
  review,
  perspective,
}: {
  review: Review;
  perspective: 'aboutMe' | 'byMe';
}) => {
  const { t } = useTranslation();
  const up = review.verdict === 'up';
  // „O mnie": autor; gdy autor usunął konto (authorName === null) → „Użytkownik usunięty".
  const heading =
    perspective === 'aboutMe'
      ? (review.authorName ?? t('account.reviews.deletedAuthor'))
      : (review.farmName ?? '');

  return (
    <Card withBorder radius="lg" padding="lg">
      <Group align="flex-start" wrap="nowrap" gap="md">
        <ThemeIcon
          size={38}
          radius="xl"
          variant="light"
          color={up ? 'forest' : 'tomato'}
        >
          {up ? <ThumbsUp size={18} /> : <ThumbsDown size={18} />}
        </ThemeIcon>
        <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
          <Group justify="space-between" wrap="nowrap">
            <Text fw={600} c="forest.9" truncate>
              {heading}
            </Text>
            <Text fz="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
              {formatDate(review.createdAt)}
            </Text>
          </Group>
          <Text fz="sm" c={review.comment ? undefined : 'dimmed'}>
            {review.comment ?? t('account.reviews.noComment')}
          </Text>
        </Stack>
      </Group>
    </Card>
  );
};
