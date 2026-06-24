import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal, Stack, Text, Textarea } from '@mantine/core';
import { forestModalHeaderStyles } from '../../../components/forestModalStyles';

type Action = 'hide' | 'restore' | 'remove';

/** Generyczny element treści poddawanej akcji moderacyjnej (oferta lub wydarzenie). */
export interface ModerationItem {
  id: number;
  title: string;
  ownerName: string | null;
}

interface ModerationActionModalProps {
  action: Action | null;
  item: ModerationItem | null;
  submitting: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}

/**
 * Wewnętrzna zawartość modala — oddzielny komponent, żeby React odmontował go
 * (i tym samym zresetował stan pola powodu) przy każdej zmianie klucza.
 */
const ModalContent = ({ action, item, submitting, onConfirm }: Omit<ModerationActionModalProps, 'onClose'>) => {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');

  if (!action || !item) return null;

  return (
    <Stack>
      <Text>{t(`admin.moderation.confirm.${action}.body` as never)}</Text>
      <Text fw={600}>{item.title} · {item.ownerName ?? '—'}</Text>
      <Textarea
        label={t('admin.moderation.reason.label')}
        placeholder={t('admin.moderation.reason.placeholder')}
        autosize
        minRows={2}
        maxRows={4}
        value={reason}
        onChange={(e) => setReason(e.currentTarget.value)}
      />
      <Button
        color={action === 'remove' || action === 'hide' ? 'tomato' : 'forest'}
        loading={submitting}
        onClick={() => onConfirm(reason)}
      >
        {t(`admin.moderation.confirm.${action}.confirm` as never)}
      </Button>
    </Stack>
  );
};

/** Modal potwierdzenia akcji moderacyjnej (ukryj/przywróć/usuń) z opcjonalnym polem powodu. */
export const ModerationActionModal = ({ action, item, submitting, onConfirm, onClose }: ModerationActionModalProps) => {
  const { t } = useTranslation();

  return (
    <Modal
      opened={action !== null}
      onClose={() => { if (!submitting) onClose(); }}
      title={action ? t(`admin.moderation.confirm.${action}.title` as never) : ''}
      centered
      closeOnClickOutside={!submitting}
      closeOnEscape={!submitting}
      withCloseButton={!submitting}
      styles={forestModalHeaderStyles}
    >
      {/* key powoduje odmontowanie i remontowanie ModalContent przy każdej nowej akcji/elemencie,
          co naturalnie resetuje stan `reason` bez potrzeby używania setState w useEffect. */}
      <ModalContent
        key={`${action}-${item?.id ?? 'none'}`}
        action={action}
        item={item}
        submitting={submitting}
        onConfirm={onConfirm}
      />
    </Modal>
  );
};
