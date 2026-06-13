import { useState } from 'react';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../core/i18n/useTk';
import { forgotPasswordRequest } from '../../api/auth';
import { ApiError } from '../../api/client';
import { makeEmailRule } from '../../core/validation/auth-validators';

/**
 * Logika ekranu „zapomniałem hasła": walidacja e‑maila i wywołanie API.
 * Odpowiedź backendu jest ZAWSZE taka sama (ochrona przed user enumeration),
 * więc po sukcesie pokazujemy stały komunikat i zostawiamy użytkownika na stronie.
 */
export const useForgotPassword = () => {
  const { t, tk } = useTk();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<{ email: string }>({
    validateInputOnBlur: true,
    initialValues: { email: '' },
    validate: {
      email: makeEmailRule(t('login.forgotPassword.errors.emailInvalid')),
    },
  });

  const handleSubmit = async (values: { email: string }) => {
    setSubmitting(true);
    try {
      const res = await forgotPasswordRequest(values.email);
      notifications.show({ color: 'green', message: tk(res.message), autoClose: 8000 });
      form.reset();
    } catch (e) {
      const message = e instanceof ApiError ? tk(e.message) : t('api.server.error');
      notifications.show({ color: 'red', title: t('login.forgotPassword.errors.title'), message });
    } finally {
      setSubmitting(false);
    }
  };

  return { form, submitting, handleSubmit };
};
