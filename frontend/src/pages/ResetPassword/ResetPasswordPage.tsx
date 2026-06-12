import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Anchor, Button, PasswordInput, Stack, Text, Title } from '@mantine/core';
import { ArrowRight, Lock } from 'lucide-react';
import { AuthLayout } from '../Login/AuthLayout';
import classes from '../Login/Auth.module.css';
import { useResetPassword } from './useResetPassword';

/**
 * Strona /reset-hasla (prezentacja; logika w useResetPassword):
 *  - bez tokenu w URL → komunikat „niekompletny link" + prośba o nowy,
 *  - z tokenem → formularz dwóch pól nowego hasła → po sukcesie redirect na logowanie.
 */
export const ResetPasswordPage = () => {
  const { t } = useTranslation();
  const { form, submitting, handleSubmit, hasToken } = useResetPassword();

  if (!hasToken) {
    return (
      <AuthLayout>
        <Stack gap="lg">
          <div>
            <Text tt="uppercase" fw={600} fz="xs" c="tomato.6">
              {t('resetPassword.noToken.eyebrow')}
            </Text>
            <Title order={2} mt={4} mb={6}>
              {t('resetPassword.noToken.title')}
            </Title>
            <Text c="dimmed" fz="sm">
              {t('resetPassword.noToken.description')}
            </Text>
          </div>
          <Text c="dimmed" fz="sm" ta="center">
            <Trans
              i18nKey="resetPassword.requestNew"
              components={{
                lnk: <Anchor component={Link} to="/przypomnij-haslo" c="tomato.6" fw={600} />,
              }}
            />
          </Text>
        </Stack>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <Stack gap="lg">
        <div>
          <Text tt="uppercase" fw={600} fz="xs" c="tomato.6">
            {t('resetPassword.eyebrow')}
          </Text>
          <Title order={2} mt={4} mb={6}>
            {t('resetPassword.title')}
          </Title>
          <Text c="dimmed" fz="sm">
            {t('resetPassword.description')}
          </Text>
        </div>

        <form onSubmit={form.onSubmit(handleSubmit)}>
          <Stack gap="md">
            <PasswordInput
              size="md"
              label={t('resetPassword.password.label')}
              description={t('resetPassword.passwordDescription')}
              placeholder={t('resetPassword.password.placeholder')}
              autoComplete="new-password"
              leftSection={<Lock size={18} />}
              {...form.getInputProps('password')}
            />
            <PasswordInput
              size="md"
              label={t('resetPassword.confirmPassword.label')}
              placeholder={t('resetPassword.confirmPassword.placeholder')}
              autoComplete="new-password"
              leftSection={<Lock size={18} />}
              {...form.getInputProps('confirmPassword')}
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
              {t('resetPassword.submit')}
            </Button>
          </Stack>
        </form>

        <Text c="dimmed" fz="sm" ta="center">
          <Trans
            i18nKey="resetPassword.backToLogin"
            components={{ lnk: <Anchor component={Link} to="/logowanie" c="tomato.6" fw={600} /> }}
          />
        </Text>
      </Stack>
    </AuthLayout>
  );
};
