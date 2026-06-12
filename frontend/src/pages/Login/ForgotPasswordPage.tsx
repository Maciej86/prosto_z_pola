import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Anchor, Button, Stack, Text, TextInput, Title } from '@mantine/core';
import { ArrowRight, Mail } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useForgotPassword } from './useForgotPassword';
import classes from './Auth.module.css';

/**
 * Widok przypomnienia hasła (ta sama rama co logowanie). Użytkownik podaje
 * e‑mail, na który wyślemy link do resetu. Logika w hooku useForgotPassword.
 */
export const ForgotPasswordPage = () => {
  const { t } = useTranslation();
  const { form, submitting, handleSubmit } = useForgotPassword();

  return (
    <AuthLayout>
      <Stack gap="lg">
        <div>
          <Text tt="uppercase" fw={600} fz="xs" c="tomato.6">
            {t('login.forgotPassword.eyebrow')}
          </Text>
          <Title order={2} mt={4} mb={6}>
            {t('login.forgotPassword.title')}
          </Title>
          <Text c="dimmed" fz="sm">
            {t('login.forgotPassword.description')}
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
              {t('login.forgotPassword.submit')}
            </Button>
          </Stack>
        </form>

        <Text c="dimmed" fz="sm" ta="center">
          <Trans
            i18nKey="login.forgotPassword.backToLogin"
            components={{
              lnk: <Anchor component={Link} to="/logowanie" c="tomato.6" fw={600} />,
            }}
          />
        </Text>
      </Stack>
    </AuthLayout>
  );
};
