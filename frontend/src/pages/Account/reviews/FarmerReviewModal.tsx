import { useTranslation } from 'react-i18next';
import { Button, Center, Group, Loader, Modal, Stack, Text, Textarea } from '@mantine/core';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import type { ReviewVerdict } from '../../../types/models';

interface ReviewTarget {
  farmerId: number;
  farmName: string;
}

/**
 * Modal wystawienia/edycji opinii o rolniku: obowiązkowa łapka w górę/dół +
 * opcjonalny krótki komentarz. „Zapisz" aktywne dopiero po wyborze łapki.
 */
export const FarmerReviewModal = ({
  target,
  loading,
  editing,
  verdict,
  onVerdictChange,
  comment,
  onCommentChange,
  submitting,
  onClose,
  onSubmit,
}: {
  target: ReviewTarget | null;
  loading: boolean;
  editing: boolean;
  verdict: ReviewVerdict | null;
  onVerdictChange: (v: ReviewVerdict) => void;
  comment: string;
  onCommentChange: (c: string) => void;
  submitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      opened={target !== null}
      onClose={onClose}
      title={t(editing ? 'account.reviews.modal.editTitle' : 'account.reviews.modal.title')}
      centered
      radius="lg"
      size="sm"
    >
      {loading ? (
        <Center py="xl">
          <Loader color="forest.6" />
        </Center>
      ) : (
        target && (
          <Stack gap="md">
            <Text fz="sm" c="dimmed">
              {t('account.reviews.modal.subtitle', { farm: target.farmName })}
            </Text>

            {/* Łapka góra/dół — dwie karty-przyciski, wybrana wypełniona kolorem. */}
            <Group grow>
              <Button
                variant={verdict === 'up' ? 'filled' : 'light'}
                color="forest"
                radius="md"
                h={56}
                leftSection={<ThumbsUp size={20} />}
                onClick={() => onVerdictChange('up')}
              >
                {t('account.reviews.modal.up')}
              </Button>
              <Button
                variant={verdict === 'down' ? 'filled' : 'light'}
                color="tomato"
                radius="md"
                h={56}
                leftSection={<ThumbsDown size={20} />}
                onClick={() => onVerdictChange('down')}
              >
                {t('account.reviews.modal.down')}
              </Button>
            </Group>

            <Textarea
              label={t('account.reviews.modal.commentLabel')}
              placeholder={t('account.reviews.modal.commentPlaceholder')}
              value={comment}
              onChange={(e) => onCommentChange(e.currentTarget.value)}
              autosize
              minRows={2}
              maxRows={5}
              maxLength={500}
            />

            <Group justify="flex-end" mt="xs">
              <Button variant="default" radius="xl" disabled={submitting} onClick={onClose}>
                {t('account.reviews.modal.cancel')}
              </Button>
              <Button
                color="forest.8"
                radius="xl"
                loading={submitting}
                disabled={!verdict}
                onClick={onSubmit}
              >
                {t('account.reviews.modal.submit')}
              </Button>
            </Group>
          </Stack>
        )
      )}
    </Modal>
  );
};
