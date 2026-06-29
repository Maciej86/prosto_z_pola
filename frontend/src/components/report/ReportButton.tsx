import { useTranslation } from 'react-i18next';
import { Button } from '@mantine/core';
import { Flag } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../core/auth/auth';
import { useReport } from './useReport';
import { ReportModal } from './ReportModal';
import type { ReportContentType } from '../../types/models';

/**
 * Przycisk „Zgłoś" dla treści publicznej. Ukryty dla właściciela i admina.
 * Niezalogowany → przekierowanie na logowanie. Zalogowany → modal zgłoszenia.
 */
export const ReportButton = ({
  contentType,
  contentId,
  ownerId,
}: {
  contentType: ReportContentType;
  contentId: number;
  ownerId: number | null;
}) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const report = useReport();

  if (user && (user.role === 'admin' || user.id === ownerId)) return null;

  const onClick = () => {
    if (!user) { navigate('/logowanie'); return; }
    report.open({ contentType, contentId });
  };

  return (
    <>
      <Button size="xs" variant="light" color="tomato" leftSection={<Flag size={14} />} onClick={onClick}>
        {t('reports.button')}
      </Button>
      <ReportModal
        opened={report.target !== null}
        reason={report.reason}
        onReasonChange={report.setReason}
        comment={report.comment}
        onCommentChange={report.setComment}
        submitting={report.submitting}
        onClose={report.close}
        onSubmit={() => void report.submit()}
      />
    </>
  );
};
