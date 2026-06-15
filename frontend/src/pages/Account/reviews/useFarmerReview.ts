import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import type { ReviewVerdict } from '../../../types/models';
import { getMyReviewForFarmer, upsertReview } from '../../../api/reviews';
import { ApiError } from '../../../api/client';
import { useAuth } from '../../../core/auth/auth';

interface ReviewTarget {
  farmerId: number;
  farmName: string;
}

/**
 * Logika wystawiania/edycji opinii o rolniku (realne API). Jedna edytowalna opinia na
 * rolnika: po otwarciu dociągamy istniejącą (prefill łapki + komentarza), zapis robi
 * upsert. Warunek wejścia (potwierdzona rezerwacja) i autora pilnuje backend.
 */
export const useFarmerReview = (onSaved?: () => void) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [target, setTarget] = useState<ReviewTarget | null>(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false); // czy opinia już istniała (edycja vs nowa)
  const [verdict, setVerdict] = useState<ReviewVerdict | null>(null);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const open = useCallback(
    (farmer: ReviewTarget) => {
      if (!user) return;
      setTarget(farmer);
      setVerdict(null);
      setComment('');
      setEditing(false);
      setLoading(true);
      void (async () => {
        try {
          const existing = await getMyReviewForFarmer(farmer.farmerId);
          if (existing) {
            setVerdict(existing.verdict);
            setComment(existing.comment ?? '');
            setEditing(true);
          }
        } catch {
          // brak prefill nie blokuje wystawienia nowej opinii — ignorujemy błąd dociągania
        } finally {
          setLoading(false);
        }
      })();
    },
    [user],
  );

  const close = useCallback(() => setTarget(null), []);

  const submit = useCallback(async () => {
    if (!target || !user || !verdict) return;
    setSubmitting(true);
    try {
      const env = await upsertReview({
        farmerId: target.farmerId,
        verdict,
        comment: comment.trim() || undefined,
      });
      notifications.show({ color: 'green', message: t(env.message as never) });
      setTarget(null);
      onSaved?.();
    } catch (e) {
      notifications.show({ color: 'red', message: t((e instanceof ApiError ? e.message : 'api.server.error') as never) });
    } finally {
      setSubmitting(false);
    }
  }, [target, user, verdict, comment, onSaved, t]);

  return {
    target,
    loading,
    editing,
    verdict,
    setVerdict,
    comment,
    setComment,
    submitting,
    open,
    close,
    submit,
  };
};
