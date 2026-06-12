import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { resetPasswordRequest } from '../../api/auth';
import { ApiError } from '../../api/client';

// Reguły siły hasła — spójne z backendem i rejestracją.
const PASSWORD_MIN = 8;
const HAS_DIGIT = /[0-9]/;
const HAS_SPECIAL = /[^A-Za-z0-9]/;

interface ResetFormValues {
  password: string;
  confirmPassword: string;
}

/**
 * Logika strony /reset-hasla. Czyta token z URL (`?token=`), waliduje nowe hasło
 * (reguły siły + zgodność powtórzenia) i woła API. Po sukcesie → komunikat i
 * przejście na logowanie; przy nieważnym/wygasłym tokenie → komunikat błędu.
 *
 * `hasToken` pozwala widokowi pokazać wariant „niekompletny link", gdy w URL
 * nie ma tokenu (zanim w ogóle wyślemy formularz).
 */
export const useResetPassword = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [submitting, setSubmitting] = useState(false);

  const tk = (key: string) => t(key as never);

  const form = useForm<ResetFormValues>({
    validateInputOnBlur: true,
    initialValues: { password: '', confirmPassword: '' },
    validate: {
      password: (v) => {
        if (v.length < PASSWORD_MIN) return t('resetPassword.errors.passwordMin');
        if (!HAS_DIGIT.test(v)) return t('resetPassword.errors.passwordDigit');
        if (!HAS_SPECIAL.test(v)) return t('resetPassword.errors.passwordSpecial');
        return null;
      },
      confirmPassword: (v, values) =>
        v === values.password ? null : t('resetPassword.errors.passwordsMismatch'),
    },
  });

  const handleSubmit = async (values: ResetFormValues) => {
    if (!token) return;
    setSubmitting(true);
    try {
      const res = await resetPasswordRequest(token, values.password);
      notifications.show({ color: 'green', message: tk(res.message) });
      navigate('/logowanie');
    } catch (e) {
      if (e instanceof ApiError && e.fields) {
        e.fields.forEach((f) => {
          // błędy pól z backendu (np. token/hasło) — pokaż pod hasłem albo jako notyfikację
          if (f.path === 'password') form.setFieldError('password', tk(f.message));
        });
        notifications.show({ color: 'red', title: t('resetPassword.errors.title'), message: tk(e.message) });
      } else {
        const message = e instanceof ApiError ? tk(e.message) : t('api.server.error');
        notifications.show({ color: 'red', title: t('resetPassword.errors.title'), message });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return { form, submitting, handleSubmit, hasToken: Boolean(token) };
};
