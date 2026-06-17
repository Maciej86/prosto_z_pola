import { useTranslation } from 'react-i18next';
import { Button, Group, Modal, Stack, Text, Textarea } from '@mantine/core';
import { Link2 } from 'lucide-react';
import { forestModalHeaderStyles } from '../../components/forestModalStyles';
import { MESSAGE_BODY_MAX } from '../../api/messages';

/** Modal „Napisz wiadomość" ze strony oferty. Link do oferty doklejany automatycznie po stronie API. */
export const MessageModal = ({
  opened,
  recipientName,
  body,
  setBody,
  submitting,
  canSubmit,
  onClose,
  onSubmit,
  hint,
}: {
  opened: boolean;
  recipientName: string;
  body: string;
  setBody: (v: string) => void;
  submitting: boolean;
  canSubmit: boolean;
  onClose: () => void;
  onSubmit: () => void;
  /** Podpowiedź pod tytułem. Brak → domyślna „link do oferty doklejony automatycznie". */
  hint?: string;
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t('messages.compose.title', { name: recipientName })}
      centered
      radius="lg"
      size="md"
      styles={forestModalHeaderStyles}
    >
      <Stack gap="md">
        <Text size="sm" c="dimmed" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {!hint && <Link2 size={16} aria-hidden />}
          {hint ?? t('messages.compose.offerHint')}
        </Text>
        <Textarea
          autosize
          minRows={4}
          maxRows={10}
          maxLength={MESSAGE_BODY_MAX}
          placeholder={t('messages.compose.placeholder')}
          value={body}
          onChange={(e) => setBody(e.currentTarget.value)}
        />
        {/* Licznik znaków — maxLength obcina też wklejanie, więc body nigdy nie przekroczy limitu. */}
        <Text size="xs" c="dimmed" ta="right" mt={-8}>
          {body.length}/{MESSAGE_BODY_MAX}
        </Text>
        <Group justify="flex-end">
          <Button variant="default" radius="xl" disabled={submitting} onClick={onClose}>
            {t('messages.compose.cancel')}
          </Button>
          <Button color="forest.8" radius="xl" loading={submitting} disabled={!canSubmit} onClick={onSubmit}>
            {t('messages.compose.send')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
};
