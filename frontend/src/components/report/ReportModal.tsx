import { Button, Modal, Select, Stack, Textarea } from '@mantine/core';
import { forestModalHeaderStyles } from '../forestModalStyles';
import { useTk } from '../../core/i18n/useTk';
import type { ReportReason } from '../../types/models';

const REASONS: ReportReason[] = ['spam', 'fraud', 'offensive', 'misleading', 'other'];

interface Props {
  opened: boolean;
  reason: ReportReason | null;
  onReasonChange: (r: ReportReason) => void;
  comment: string;
  onCommentChange: (c: string) => void;
  submitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
}

/** Modal zgłoszenia treści: kategoria powodu + opcjonalny komentarz. */
export const ReportModal = ({ opened, reason, onReasonChange, comment, onCommentChange, submitting, onClose, onSubmit }: Props) => {
  const { tk } = useTk();
  return (
    <Modal
      opened={opened}
      onClose={() => { if (!submitting) onClose(); }}
      title={tk('reports.modal.title')}
      centered
      closeOnClickOutside={!submitting}
      withCloseButton={!submitting}
      styles={forestModalHeaderStyles}
    >
      <Stack>
        <Select
          label={tk('reports.modal.reasonLabel')}
          placeholder={tk('reports.modal.reasonPlaceholder')}
          value={reason}
          onChange={(v) => v && onReasonChange(v as ReportReason)}
          data={REASONS.map((r) => ({ value: r, label: tk(`reports.reasons.${r}`) }))}
        />
        <Textarea
          label={tk('reports.modal.commentLabel')}
          placeholder={tk('reports.modal.commentPlaceholder')}
          autosize minRows={2} maxRows={5} maxLength={500}
          value={comment}
          onChange={(e) => onCommentChange(e.currentTarget.value)}
        />
        <Button color="tomato" loading={submitting} disabled={!reason} onClick={onSubmit}>
          {tk('reports.modal.submit')}
        </Button>
      </Stack>
    </Modal>
  );
};
