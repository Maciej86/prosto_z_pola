import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { verifyEmailRequest, resendVerificationRequest } from '../../api/auth';
import { ApiError } from '../../api/client';

/**
 * Faza widoku /verify:
 *  - 'checking'      — jest token w URL, trwa wywołanie /verify,
 *  - 'success'       — potwierdzono, za chwilę redirect na logowanie,
 *  - 'errorInvalid'  — token zły/użyty → pokazujemy formularz „wyślij ponownie",
 *  - 'errorExpired'  — token wygasł → formularz „wyślij ponownie",
 *  - 'resend'        — brak tokenu w URL (np. wejście z blokady logowania) → od razu formularz.
 */
export type VerifyPhase = 'checking' | 'success' | 'errorInvalid' | 'errorExpired' | 'resend';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REDIRECT_DELAY_MS = 2000;

/**
 * Logika strony /verify. Z tokenem w URL → weryfikuje adres i po sukcesie
 * przerzuca na logowanie. Bez tokenu (lub po błędzie) → udostępnia formularz
 * ponownej wysyłki linku. Odpowiedź /resend jest zawsze taka sama (backend nie
 * zdradza, czy konto istnieje) — pokazujemy stały komunikat sukcesu.
 */
export const useVerifyEmail = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [phase, setPhase] = useState<VerifyPhase>(token ? 'checking' : 'resend');
  const [submitting, setSubmitting] = useState(false);
  const ranRef = useRef(false); // ochrona przed podwójnym /verify w StrictMode

  const tk = (key: string) => t(key as never);

  const form = useForm<{ email: string }>({
    validateInputOnBlur: true,
    initialValues: { email: searchParams.get('email') ?? '' },
    validate: {
      email: (v) => (EMAIL_RE.test(v) ? null : t('login.signIn.errors.emailInvalid')),
    },
  });

  // Weryfikacja tokenu — raz, gdy jest token w URL.
  useEffect(() => {
    if (!token || ranRef.current) return;
    ranRef.current = true;
    void (async () => {
      try {
        await verifyEmailRequest(token);
        setPhase('success');
      } catch (e) {
        if (e instanceof ApiError && e.message === 'api.auth.verifyExpired') {
          setPhase('errorExpired');
        } else {
          setPhase('errorInvalid');
        }
      }
    })();
  }, [token]);

  // Po sukcesie — automatyczny redirect na logowanie.
  useEffect(() => {
    if (phase !== 'success') return;
    const id = setTimeout(() => navigate('/logowanie'), REDIRECT_DELAY_MS);
    return () => clearTimeout(id);
  }, [phase, navigate]);

  const handleResend = async (values: { email: string }) => {
    setSubmitting(true);
    try {
      const res = await resendVerificationRequest(values.email);
      notifications.show({ color: 'green', message: tk(res.message) });
    } catch (e) {
      const message = e instanceof ApiError ? tk(e.message) : t('api.server.error');
      notifications.show({ color: 'red', message });
    } finally {
      setSubmitting(false);
    }
  };

  return { phase, form, submitting, handleResend, goToLogin: () => navigate('/logowanie') };
};
