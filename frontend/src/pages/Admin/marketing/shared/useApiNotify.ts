import { useCallback } from 'react';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../../../../api/client';
import { useTk } from '../../../../core/i18n/useTk';

/** Wspólne powiadomienia modułów marketingu: sukces z kluczem z API, błąd z ApiError. */
export const useApiNotify = () => {
  const { tk } = useTk();
  const success = useCallback((messageKey: string) => {
    if (messageKey) notifications.show({ color: 'green', message: tk(messageKey) });
  }, [tk]);
  const error = useCallback((e: unknown) => {
    notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
  }, [tk]);
  return { success, error };
};
