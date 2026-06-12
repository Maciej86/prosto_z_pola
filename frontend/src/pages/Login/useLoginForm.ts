import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../core/auth/auth';
import { ApiError } from '../../api/client';
import { makeEmailRule } from '../../core/validation/auth-validators';

export interface LoginFormValues {
  email: string;
  password: string;
}

/**
 * Logika ekranu logowania: stan i walidacja formularza (Mantine useForm),
 * wywołanie auth.login oraz obsługa błędów.
 *
 * Szczególny przypadek: konto niezweryfikowane (`api.auth.emailNotVerified`).
 * Wtedy zamiast zwykłego błędu kierujemy użytkownika na stronę /verify
 * (z prefillem e‑maila), gdzie może od razu wysłać link ponownie.
 */
export const useLoginForm = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { login } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  // Klucz tłumaczenia z backendu przychodzi jako string — t() jest typowane, więc rzutujemy.
  const tk = (key: string) => t(key as never);

  const notifyError = (message: string) => {
    if (!message) return;
    notifications.show({ color: 'red', title: t('login.signIn.errors.title'), message });
  };

  const form = useForm<LoginFormValues>({
    validateInputOnBlur: true,
    initialValues: { email: '', password: '' },
    validate: {
      email: makeEmailRule(t('login.signIn.errors.emailInvalid')),
      password: (v) => (v.length > 0 ? null : t('login.signIn.errors.passwordRequired')),
    },
  });

  const handleSubmit = async (values: LoginFormValues) => {
    setSubmitting(true);
    try {
      await login(values.email, values.password);
      notifications.show({ color: 'green', message: t('api.auth.loginSuccess') });
      navigate('/konto');
    } catch (e) {
      if (e instanceof ApiError && e.message === 'api.auth.emailNotVerified') {
        // Konto niezweryfikowane → na /verify z prefillem e‑maila (formularz „wyślij ponownie").
        notifications.show({ color: 'yellow', message: t('api.auth.emailNotVerified') });
        navigate(`/verify?email=${encodeURIComponent(values.email)}`);
      } else if (e instanceof ApiError) {
        notifyError(tk(e.message));
      } else {
        notifyError(t('api.server.error'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return { form, submitting, handleSubmit };
};
