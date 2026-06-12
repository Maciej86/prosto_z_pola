import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { resetPasswordRequest } from '../../api/auth';
import { ApiError } from '../../api/client';
import { makePasswordRule } from '../../core/validation/auth-validators';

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
      password: makePasswordRule({
        min: t('resetPassword.errors.passwordMin'),
        digit: t('resetPassword.errors.passwordDigit'),
        special: t('resetPassword.errors.passwordSpecial'),
      }),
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
        // Błędy walidacji per pole. Hasło wpinamy pod pole; błąd pola `token`
        // oznacza uszkodzony link (nie da się go poprawić w formularzu) — pokazujemy
        // czytelny komunikat z sugestią poproszenia o nowy link.
        const passwordErr = e.fields.find((f) => f.path === 'password');
        if (passwordErr) form.setFieldError('password', tk(passwordErr.message));
        const tokenErr = e.fields.find((f) => f.path === 'token');
        notifications.show({
          color: 'red',
          title: t('resetPassword.errors.title'),
          message: tokenErr ? t('resetPassword.errors.brokenLink') : tk(e.message),
        });
      } else {
        // resetInvalid / resetExpired (koperta) lub błąd sieci/serwera.
        const message = e instanceof ApiError ? tk(e.message) : t('api.server.error');
        notifications.show({ color: 'red', title: t('resetPassword.errors.title'), message });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return { form, submitting, handleSubmit, hasToken: Boolean(token) };
};
