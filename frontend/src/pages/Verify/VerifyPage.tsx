import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Anchor, Button, Center, Loader, Stack, Text, TextInput, Title } from '@mantine/core';
import { ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import { AuthLayout } from '../Login/AuthLayout';
import classes from '../Login/Auth.module.css';
import { useVerifyEmail, type VerifyPhase } from './useVerifyEmail';

/** Nagłówek (eyebrow + tytuł) zależny od fazy — dla wariantów z formularzem. */
const headerKeys = (phase: VerifyPhase) => {
  switch (phase) {
    case 'errorInvalid':
      return { eyebrow: 'verify.error.eyebrow', title: 'verify.error.titleInvalid', desc: 'verify.error.description' } as const;
    case 'errorExpired':
      return { eyebrow: 'verify.error.eyebrow', title: 'verify.error.titleExpired', desc: 'verify.error.description' } as const;
    default: // 'resend'
      return { eyebrow: 'verify.resend.eyebrow', title: 'verify.resend.title', desc: 'verify.resend.description' } as const;
  }
};

/**
 * Strona /verify (prezentacja; logika w useVerifyEmail):
 *  - z tokenem → „Trwa weryfikacja…" → sukces (auto‑redirect) lub błąd,
 *  - bez tokenu / po błędzie → formularz ponownej wysyłki linku.
 */
export const VerifyPage = () => {
  const { t } = useTranslation();
  const { phase, form, submitting, handleResend, goToLogin } = useVerifyEmail();

  if (phase === 'checking') {
    return (
      <AuthLayout>
        <Stack gap="lg" align="center" ta="center">
          <Loader color="tomato.6" />
          <div>
            <Text tt="uppercase" fw={600} fz="xs" c="tomato.6">
              {t('verify.checking.eyebrow')}
            </Text>
            <Title order={2} mt={4} mb={6}>
              {t('verify.checking.title')}
            </Title>
            <Text c="dimmed" fz="sm">
              {t('verify.checking.description')}
            </Text>
          </div>
        </Stack>
      </AuthLayout>
    );
  }

  if (phase === 'success') {
    return (
      <AuthLayout>
        <Stack gap="lg" align="center" ta="center">
          <Center c="forest.6">
            <CheckCircle2 size={48} />
          </Center>
          <div>
            <Text tt="uppercase" fw={600} fz="xs" c="forest.6">
              {t('verify.success.eyebrow')}
            </Text>
            <Title order={2} mt={4} mb={6}>
              {t('verify.success.title')}
            </Title>
            <Text c="dimmed" fz="sm">
              {t('verify.success.description')}
            </Text>
          </div>
          <Button
            onClick={goToLogin}
            radius="xl"
            color="tomato.6"
            className={classes.primaryBtn}
            rightSection={<ArrowRight size={18} />}
          >
            {t('verify.success.goToLogin')}
          </Button>
        </Stack>
      </AuthLayout>
    );
  }

  // 'errorInvalid' | 'errorExpired' | 'resend' — formularz ponownej wysyłki
  const keys = headerKeys(phase);
  return (
    <AuthLayout>
      <Stack gap="lg">
        <div>
          <Text tt="uppercase" fw={600} fz="xs" c="tomato.6">
            {t(keys.eyebrow)}
          </Text>
          <Title order={2} mt={4} mb={6}>
            {t(keys.title)}
          </Title>
          <Text c="dimmed" fz="sm">
            {t(keys.desc)}
          </Text>
        </div>

        <form onSubmit={form.onSubmit(handleResend)}>
          <Stack gap="md">
            <TextInput
              size="md"
              label={t('verify.emailLabel')}
              type="email"
              placeholder={t('verify.emailPlaceholder')}
              autoComplete="email"
              leftSection={<Mail size={18} />}
              {...form.getInputProps('email')}
            />
            <Button
              type="submit"
              fullWidth
              size="md"
              radius="xl"
              color="tomato.6"
              className={classes.primaryBtn}
              loading={submitting}
              rightSection={<ArrowRight size={18} />}
            >
              {t('verify.resendSubmit')}
            </Button>
          </Stack>
        </form>

        <Text c="dimmed" fz="sm" ta="center">
          <Trans
            i18nKey="verify.backToLogin"
            components={{ lnk: <Anchor component={Link} to="/logowanie" c="tomato.6" fw={600} /> }}
          />
        </Text>
      </Stack>
    </AuthLayout>
  );
};
