import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import { createBroadcast } from '../../../api/broadcasts';
import type { BroadcastAudience } from '../../../types/models';

/** Stan + wysyłka formularza ogłoszenia. `onSent` wywoływane po sukcesie (odświeżenie historii). */
export const useBroadcastCompose = (onSent: () => void) => {
  const { t } = useTranslation();
  const { tk } = useTk();
  const [audience, setAudience] = useState<BroadcastAudience>('all');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = useMemo(() => subject.trim().length > 0 && body.trim().length > 0, [subject, body]);

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const env = await createBroadcast({ audience, subject: subject.trim(), body: body.trim() });
      // tk nie obsługuje interpolacji — używamy t() bezpośrednio z {count} dla klucza api.broadcasts.sent
      notifications.show({ color: 'green', message: t(env.message as never, { count: env.data?.recipients ?? 0 }) });
      setSubject(''); setBody(''); setAudience('all');
      onSent();
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setSubmitting(false);
    }
  }, [audience, subject, body, canSubmit, onSent, t, tk]);

  return { audience, setAudience, subject, setSubject, body, setBody, submitting, submit, canSubmit };
};
