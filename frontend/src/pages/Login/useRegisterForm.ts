import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { registerRequest } from '../../api/auth';
import { ApiError } from '../../api/client';
import type { Role } from './RoleSwitch';

// Reguła siły hasła — MUSI być spójna z backendem (backend/src/modules/auth/auth.schema.ts).
const PASSWORD_MIN = 8;
const HAS_DIGIT = /[0-9]/;
const HAS_SPECIAL = /[^A-Za-z0-9]/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  // Klucz tłumaczenia przychodzi z backendu jako string — t() jest typowane, więc rzutujemy.
  const tk = (key: string) => t(key as never);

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
      email: (v) => (EMAIL_RE.test(v) ? null : t('login.signUp.errors.emailInvalid')),
      displayName: (v) =>
        v.trim().length >= 2 ? null : t('login.signUp.errors.displayNameMin'),
      password: (v) => {
        if (v.length < PASSWORD_MIN) return t('login.signUp.errors.passwordMin');
        if (!HAS_DIGIT.test(v)) return t('login.signUp.errors.passwordDigit');
        if (!HAS_SPECIAL.test(v)) return t('login.signUp.errors.passwordSpecial');
        return null;
      },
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
