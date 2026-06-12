import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import {
  Anchor,
  Button,
  Checkbox,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { ArrowRight, Lock, Mail, Tractor, User } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { RoleSwitch } from './RoleSwitch';
import { useRegisterForm } from './useRegisterForm';

/**
 * Widok rejestracji (ta sama rama co logowanie). Pola zgodne z minimalizacją
 * danych RODO: bez imienia/nazwiska — tylko nick (display_name) i, dla rolnika,
 * nazwa gospodarstwa (farm_name). Logika i walidacja w hooku useRegisterForm;
 * faktyczna wysyłka do API dojdzie z useAuth.
 */
export const RegisterPage = () => {
  const { t } = useTranslation();
  const form = useRegisterForm();
  const isFarmer = form.values.role === 'farmer';

  return (
    <AuthLayout>
      <Stack gap="lg">
        <div>
          <Text tt="uppercase" fw={600} fz="xs" c="tomato.6">
            {t('login.signUp.eyebrow')}
          </Text>
          <Title order={2} mt={4} mb={6}>
            {t('login.signUp.title')}
          </Title>
          <Text c="dimmed" fz="sm">
            <Trans
              i18nKey="login.signUp.hasAccount"
              components={{
                lnk: <Anchor component={Link} to="/logowanie" c="tomato.6" fw={600} />,
              }}
            />
          </Text>
        </div>

        <RoleSwitch
          value={form.values.role}
          onChange={(role) => form.setFieldValue('role', role)}
        />

        {/* onSubmit odpali się dopiero po przejściu walidacji (puste TODO → useAuth) */}
        <form onSubmit={form.onSubmit(() => {})}>
          <Stack gap="md">
            <TextInput
              size="md"
              label={t('login.signUp.displayName.label')}
              description={t('login.signUp.displayName.description')}
              placeholder={t('login.signUp.displayName.placeholder')}
              autoComplete="nickname"
              leftSection={<User size={18} />}
              {...form.getInputProps('displayName')}
            />

            {isFarmer && (
              <TextInput
                size="md"
                label={t('login.signUp.farmName.label')}
                placeholder={t('login.signUp.farmName.placeholder')}
                autoComplete="organization"
                leftSection={<Tractor size={18} />}
                {...form.getInputProps('farmName')}
              />
            )}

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
              placeholder={t('login.signUp.passwordPlaceholder')}
              autoComplete="new-password"
              leftSection={<Lock size={18} />}
              {...form.getInputProps('password')}
            />
            <PasswordInput
              size="md"
              label={t('login.signUp.confirmPassword.label')}
              placeholder={t('login.signUp.confirmPassword.placeholder')}
              autoComplete="new-password"
              leftSection={<Lock size={18} />}
              {...form.getInputProps('confirmPassword')}
            />

            <Checkbox
              size="sm"
              label={
                <Text fz="sm">
                  <Trans
                    i18nKey="login.signUp.terms"
                    components={{
                      terms: <Anchor href="#" c="tomato.6" fw={600} inherit />,
                      privacy: <Anchor href="#" c="tomato.6" fw={600} inherit />,
                    }}
                  />
                </Text>
              }
              {...form.getInputProps('acceptTerms', { type: 'checkbox' })}
            />

            <Button
              type="submit"
              fullWidth
              size="md"
              radius="xl"
              color="forest"
              rightSection={<ArrowRight size={18} />}
            >
              {isFarmer ? t('login.signUp.submitFarmer') : t('login.signUp.submitCustomer')}
            </Button>
          </Stack>
        </form>
      </Stack>
    </AuthLayout>
  );
};
