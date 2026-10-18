import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../core/i18n/useTk';
import { registerRequest } from '../../api/auth';
import { track } from '../../core/analytics/track';
import { ApiError } from '../../api/client';
import { makeEmailRule, makePasswordRule } from '../../core/validation/auth-validators';
import type { Role } from './RoleSwitch';

export interface RegisterFormValues {
  role: Role;
  displayName: string;
  farmName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
}

/**
 * Logika ekranu rejestracji: stan i walidacja formularza (Mantine useForm),
 * wysyłka do API oraz mapowanie błędów backendu na pola.
 *
 * Zwraca:
 *  - `form`        — instancja formularza (binduje pola w widoku),
 *  - `submitting`  — czy trwa żądanie (blokada pól + loader na przycisku),
 *  - `handleSubmit`— handler do `form.onSubmit(...)`.
 *
 * Błędy serwera (409 / sieć / 500) pokazujemy jako powiadomienia Mantine
 * (od góry ekranu). Pole `confirmPassword` jest tylko po stronie frontu —
 * do API leci samo `password`.
 */
export const useRegisterForm = () => {
  const { t, tk } = useTk();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  // Klucz tłumaczenia przychodzi z backendu jako string — t() jest typowane, więc rzutujemy.

  const notifyError = (message: string) => {
    if (!message) return; // puste message → nie pokazujemy Notifications
    notifications.show({ color: 'red', title: t('login.signUp.errors.title'), message });
  };

  const form = useForm<RegisterFormValues>({
    mode: 'controlled', // potrzebujemy reaktywnego `role` do warunkowego pola farmName
    validateInputOnBlur: true,
    initialValues: {
      role: 'farmer',
      displayName: '',
      farmName: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
    validate: {
      email: makeEmailRule(t('login.signUp.errors.emailInvalid')),
      displayName: (v) =>
        v.trim().length >= 2 ? null : t('login.signUp.errors.displayNameMin'),
      password: makePasswordRule({
        min: t('login.signUp.errors.passwordMin'),
        digit: t('login.signUp.errors.passwordDigit'),
        special: t('login.signUp.errors.passwordSpecial'),
      }),
      confirmPassword: (v, values) =>
        v === values.password ? null : t('login.signUp.errors.passwordsMismatch'),
      acceptTerms: (v) => (v ? null : t('login.signUp.errors.termsRequired')),
    },
  });

  const handleSubmit = async (values: RegisterFormValues) => {
    setSubmitting(true);
    try {
      const res = await registerRequest({
        email: values.email,
        password: values.password,
        displayName: values.displayName,
        role: values.role,
        farmName: values.role === 'farmer' ? values.farmName || undefined : undefined,
      });
      track('register_complete', { role: values.role });
      // Bez auto-logowania — sukces (komunikat z backendu) + przejście na logowanie.
      // Dłuższy autoClose: komunikat zawiera instrukcję (sprawdź skrzynkę / wyślij ponownie).
      const successMessage = tk(res.message);
      if (successMessage) {
        notifications.show({ color: 'green', message: successMessage, autoClose: 12000 });
      }
      navigate('/logowanie');
    } catch (e) {
      if (e instanceof ApiError && e.fields) {
        // 400 — błędy per pole; tłumaczymy klucze i wpinamy pod właściwe pola
        // (zwykle złapie je wcześniej walidacja frontu).
        e.fields.forEach((f) =>
          form.setFieldError(f.path as keyof RegisterFormValues, tk(f.message)),
        );
      } else if (e instanceof ApiError && e.message === 'api.auth.displayNameTaken') {
        // Zajęta nazwa wyświetlana — pokaż błąd przy właściwym polu.
        form.setFieldError('displayName', tk(e.message));
      } else if (e instanceof ApiError) {
        // 409 / 500 / sieć — `message` to klucz tłumaczenia.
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
