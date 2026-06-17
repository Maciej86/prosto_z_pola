import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { sendMessageToFarmer } from '../../api/messages';
import { ApiError } from '../../api/client';
import { useAuthGate } from '../../hooks/useAuthGate';

/**
 * „Napisz wiadomość" ze strony gospodarstwa (bez kontekstu oferty). Anonim → modal
 * logowania; zalogowany → modal pisania; po wysłaniu backend znajduje/tworzy wątek z rolnikiem.
 * Kształt zwrotki = useStartMessage (zasila ten sam MessageModal).
 */
export const useFarmerMessage = (farmerId: number) => {
  const { t } = useTranslation();
  const gate = useAuthGate();
  const [opened, setOpened] = useState(false);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const open = useCallback(() => gate.requireAuth(() => setOpened(true)), [gate]);
  const close = useCallback(() => { setOpened(false); setBody(''); }, []);
  const canSubmit = body.trim().length > 0;

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const env = await sendMessageToFarmer(farmerId, body.trim());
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
  }, [canSubmit, farmerId, body, t, close]);

  return { opened, body, setBody, submitting, canSubmit, open, close, submit, authGate: gate };
};
