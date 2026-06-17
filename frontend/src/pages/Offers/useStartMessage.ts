import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { sendMessageFromOffer } from '../../api/messages';
import { ApiError } from '../../api/client';
import { useAuthGate } from '../../hooks/useAuthGate';

/**
 * Logika „Napisz wiadomość" ze strony oferty. Anonim → wspólny modal logowania.
 * Zalogowany → modal pisania; po wysłaniu znajdujemy/tworzymy wątek (backend) i
 * doklejamy link do oferty automatycznie.
 */
export const useStartMessage = (offerId: number) => {
  const { t } = useTranslation();
  const gate = useAuthGate();
  const [opened, setOpened] = useState(false);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const open = useCallback(() => gate.requireAuth(() => setOpened(true)), [gate]);
  const close = useCallback(() => {
    setOpened(false);
    setBody('');
  }, []);

  const canSubmit = body.trim().length > 0;

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const env = await sendMessageFromOffer(offerId, body.trim());
      notifications.show({ color: 'green', message: t(env.message as never) });
      close();
    } catch (e) {
      notifications.show({
        color: 'red',
        message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
      });
    } finally {
      setSubmitting(false);
    }
  }, [canSubmit, offerId, body, t, close]);

  return { opened, body, setBody, submitting, canSubmit, open, close, submit, authGate: gate };
};
