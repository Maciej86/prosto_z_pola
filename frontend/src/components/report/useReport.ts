import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../core/i18n/useTk';
import { ApiError } from '../../api/client';
import { submitReport } from '../../api/reports';
import type { ReportContentType, ReportReason } from '../../types/models';

interface ReportTarget { contentType: ReportContentType; contentId: number; }

/** Logika zgłaszania treści: otwarcie modala, wybór powodu+komentarz, wysyłka. */
export const useReport = () => {
  const { tk } = useTk();
  const [target, setTarget] = useState<ReportTarget | null>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const open = useCallback((t: ReportTarget) => {
    setTarget(t); setReason(null); setComment('');
  }, []);
  const close = useCallback(() => setTarget(null), []);

  const submit = useCallback(async () => {
    if (!target || !reason) return;
    setSubmitting(true);
    try {
      const env = await submitReport({ contentType: target.contentType, contentId: target.contentId, reason, comment: comment.trim() || undefined });
      notifications.show({ color: 'green', message: tk(env.message ?? 'api.reports.created') });
      setTarget(null);
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setSubmitting(false);
    }
  }, [target, reason, comment, tk]);

  return { target, open, close, reason, setReason, comment, setComment, submitting, submit };
};
