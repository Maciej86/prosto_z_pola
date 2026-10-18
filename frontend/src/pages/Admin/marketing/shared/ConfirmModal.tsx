import { Button, Group, Modal, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { forestModalHeaderStyles } from '../../../../components/forestModalStyles';

/** Potwierdzenie akcji nieodwracalnej (usunięcie) — wspólny zielony nagłówek modali. */
export const ConfirmModal = ({
  opened, title, body, confirmLabel, submitting, onConfirm, onClose,
}: {
  opened: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  submitting?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Modal opened={opened} onClose={onClose} title={title} centered styles={forestModalHeaderStyles}>
      <Text mb="lg">{body}</Text>
      <Group justify="flex-end">
        <Button variant="subtle" color="gray" onClick={onClose} disabled={submitting}>{t('admin.marketing.common.cancel')}</Button>
        <Button color="tomato" loading={submitting} onClick={onConfirm}>{confirmLabel}</Button>
      </Group>
    </Modal>
  );
};
