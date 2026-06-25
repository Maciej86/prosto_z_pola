import { Badge, Box, Button, Checkbox, Group, Stack, Text, ThemeIcon } from '@mantine/core';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ModerationReview } from '../../../types/models';
import { formatDate } from '../../../core/format/datetime';

interface Props {
  review: ModerationReview;
  checked: boolean;
  busy: boolean;
  isLast: boolean;
  onToggle: (id: number) => void;
  onHide: () => void;
  onRestore: () => void;
  onRemove: () => void;
}

/** Wiersz opinii w panelu moderacji: checkbox + werdykt + komentarz + autor/rolnik + akcje. */
export const ModerationReviewRow = ({ review, checked, busy, isLast, onToggle, onHide, onRestore, onRemove }: Props) => {
  const { t } = useTranslation();
  const up = review.verdict === 'up';

  return (
    <Box p="md" style={{ borderBottom: isLast ? undefined : '1px solid var(--mantine-color-gray-2)' }}>
      <Group align="flex-start" wrap="nowrap" gap="md">
        <Checkbox checked={checked} onChange={() => onToggle(review.id)} aria-label={`select-${review.id}`} mt={4} />
        <ThemeIcon size={36} radius="xl" variant="light" color={up ? 'forest' : 'tomato'}>
          {up ? <ThumbsUp size={18} /> : <ThumbsDown size={18} />}
        </ThemeIcon>
        <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
          <Group justify="space-between" wrap="nowrap">
            <Text fw={600} c="forest.9" truncate>
              {review.farmName ?? '—'} · {review.authorName ?? '—'}
            </Text>
            <Group gap="xs" wrap="nowrap">
              <Badge color={review.isModerated ? 'tomato' : 'gray'} variant="light">
                {review.isModerated ? t('admin.moderation.reviews.state.hidden') : t('admin.moderation.reviews.state.visible')}
              </Badge>
              <Text fz="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>{formatDate(review.createdAt)}</Text>
            </Group>
          </Group>
          <Text fz="sm" c={review.comment ? undefined : 'dimmed'}>
            {review.comment ?? t('admin.moderation.reviews.noComment')}
          </Text>
          <Group gap="xs" mt={4}>
            {review.isModerated ? (
              <Button size="xs" variant="default" loading={busy} onClick={onRestore}>
                {t('admin.moderation.reviews.actions.restore')}
              </Button>
            ) : (
              <Button size="xs" variant="default" loading={busy} onClick={onHide}>
                {t('admin.moderation.reviews.actions.hide')}
              </Button>
            )}
            <Button size="xs" color="tomato" variant="light" loading={busy} onClick={onRemove}>
              {t('admin.moderation.reviews.actions.remove')}
            </Button>
          </Group>
        </Stack>
      </Group>
    </Box>
  );
};
