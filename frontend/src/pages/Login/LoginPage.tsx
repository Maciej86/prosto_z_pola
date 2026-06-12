import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import {
  Anchor,
  Button,
  Group,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useLoginForm } from './useLoginForm';
import classes from './Auth.module.css';

/**
 * Widok logowania. Prezentacja; cała logika (walidacja, /login, obsługa
 * blokady niezweryfikowanych) siedzi w hooku useLoginForm.
 *
 * Brak przełącznika roli — rola wynika z konta, nie z wyboru przy logowaniu.
 */
export const LoginPage = () => {
  const { t } = useTranslation();
  const { form, submitting, handleSubmit } = useLoginForm();

  return (
    <AuthLayout>
      <Stack gap="lg">
        <div>
          <Text tt="uppercase" fw={600} fz="xs" c="tomato.6">
            {t('login.signIn.eyebrow')}
          </Text>
          <Title order={2} mt={4} mb={6}>
            {t('login.signIn.title')}
          </Title>
          <Text c="dimmed" fz="sm">
            <Trans
              i18nKey="login.signIn.noAccount"
              components={{
                lnk: <Anchor component={Link} to="/rejestracja" c="tomato.6" fw={600} />,
              }}
            />
          </Text>
        </div>

        <form onSubmit={form.onSubmit(handleSubmit)}>
          <Stack gap="md">
            <TextInput
              size="md"
              label={t('login.fields.email.label')}
              type="email"
              placeholder={t('login.fields.email.placeholder')}
              autoComplete="email"
              leftSection={<Mail size={18} />}
              {...form.getInputProps('email')}
            />
            <PasswordInput
              size="md"
              label={t('login.fields.password.label')}
              placeholder={t('login.signIn.passwordPlaceholder')}
              autoComplete="current-password"
              leftSection={<Lock size={18} />}
              {...form.getInputProps('password')}
            />

            <Group justify="flex-end">
              <Anchor component={Link} to="/przypomnij-haslo" c="tomato.6" fw={600} fz="sm">
                {t('login.signIn.forgot')}
              </Anchor>
            </Group>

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
              {t('login.signIn.submit')}
            </Button>
          </Stack>
        </form>

        <Text c="dimmed" fz="sm" ta="center">
          <Trans
            i18nKey="login.signIn.resend"
            components={{
              lnk: <Anchor component={Link} to="/verify" c="tomato.6" fw={600} />,
            }}
          />
        </Text>

        <Text c="dimmed" fz="xs" ta="center">
          <Trans
            i18nKey="login.signIn.legal"
            components={{
              terms: <Anchor href="#" c="tomato.6" fw={600} inherit />,
              privacy: <Anchor href="#" c="tomato.6" fw={600} inherit />,
            }}
          />
        </Text>
      </Stack>
    </AuthLayout>
  );
};
