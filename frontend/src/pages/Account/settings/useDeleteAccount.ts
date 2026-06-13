import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../../../api/client';
import { deleteAccount } from '../../../api/account';
import { useAuth } from '../../../core/auth/auth';
import { useTk } from '../../../core/i18n/useTk';

export const useDeleteAccount = () => {
  const { tk } = useTk();
  const navigate = useNavigate();
  const { clearSession } = useAuth();
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');

  const confirm = async () => {
    setBusy(true);
    try {
      await deleteAccount(password);
      clearSession(); // czyści usera/token w pamięci (refresh-cookie skasował backend)
      notifications.show({ color: 'green', message: tk('api.account.deleted') });
      navigate('/');
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setBusy(false);
    }
  };

  return { password, setPassword, busy, confirm };
};
