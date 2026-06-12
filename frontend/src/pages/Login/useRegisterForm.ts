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

  const notifyError = (message: string) =>
    notifications.show({ color: 'red', title: t('login.signUp.errors.title'), message });

  const notifySuccess = () =>
    notifications.show({
      color: 'green',
      title: t('login.signUp.success.title'),
      message: t('login.signUp.success.message'),
    });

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
      await registerRequest({
        email: values.email,
        password: values.password,
        displayName: values.displayName,
        role: values.role,
        farmName: values.role === 'farmer' ? values.farmName || undefined : undefined,
      });
      // Bez auto-logowania — sukces + przejście na logowanie.
      notifySuccess();
      navigate('/logowanie');
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        notifyError(t('login.signUp.errors.emailTaken'));
      } else if (e instanceof ApiError && e.status === 400 && e.details) {
        // Backend (ZOD) zwraca błędy per pole — wpinamy je pod właściwe pola
        // (zwykle złapie je wcześniej walidacja frontu).
        e.details.forEach((d) =>
          form.setFieldError(d.path as keyof RegisterFormValues, d.message),
        );
      } else {
        notifyError(t('login.signUp.errors.server'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return { form, submitting, handleSubmit };
};
