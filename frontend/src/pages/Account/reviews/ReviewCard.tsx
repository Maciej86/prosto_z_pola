import { Alert, Button, Card, Group, Stack, Text, ThemeIcon } from '@mantine/core';
import { EyeOff, Pencil, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Review } from '../../../types/models';
import { formatDate } from '../../../core/format/datetime';

/**
 * Karta opinii (kciuk góra/dół + komentarz). `perspective` decyduje, kogo
 * pokazujemy w nagłówku: na liście „o mnie" autora opinii, na liście „napisane
 * przeze mnie" — rolnika, którego opinia dotyczy. `onEdit` (tylko `byMe`) pokazuje
 * przycisk „Edytuj opinię" — otwiera wspólny modal edycji (`FarmerReviewModal`).
 */
export const ReviewCard = ({
  review,
  perspective,
  onEdit,
}: {
  review: Review;
  perspective: 'aboutMe' | 'byMe';
  onEdit?: (target: { farmerId: number; farmName: string }) => void;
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
          {perspective === 'byMe' && review.isModerated && (
            <Alert color="tomato" variant="light" icon={<EyeOff size={16} />} mt={4} p="xs">
              <Text fw={600} fz="sm">{t('account.reviews.moderatedTitle')}</Text>
              <Text fz="xs">{t('account.reviews.moderatedBody')}</Text>
            </Alert>
          )}
          {perspective === 'byMe' && onEdit && (
            <Group mt={4}>
              <Button
                size="xs"
                variant="light"
                color="forest"
                leftSection={<Pencil size={14} />}
                onClick={() => onEdit({ farmerId: review.farmerId, farmName: review.farmName ?? '' })}
              >
                {t('account.reviews.editButton')}
              </Button>
            </Group>
          )}
        </Stack>
      </Group>
    </Card>
  );
};
