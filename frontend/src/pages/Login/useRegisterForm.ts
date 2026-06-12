import { useForm } from '@mantine/form';
import { useTranslation } from 'react-i18next';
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
 * Logika formularza rejestracji: stan pól + walidacja (Mantine useForm).
 * Komunikaty idą z i18n. Pole `confirmPassword` jest tylko po stronie frontu —
 * do API wysyłamy samo `password`. Wysyłka (request) dojdzie z hookiem useAuth.
 */
export const useRegisterForm = () => {
  const { t } = useTranslation();

  return useForm<RegisterFormValues>({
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
    },
  });
};
