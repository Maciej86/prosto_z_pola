import { useState } from 'react';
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
import { RoleSwitch, type Role } from './RoleSwitch';

/**
 * Widok rejestracji (ta sama rama co logowanie). Pola zgodne z minimalizacją
 * danych RODO: bez imienia/nazwiska — tylko nick (display_name) i, dla rolnika,
 * nazwa gospodarstwa (farm_name). Na razie BEZ logiki — trafi do useAuth.
 */
export const RegisterPage = () => {
  const { t } = useTranslation();
  const [role, setRole] = useState<Role>('farmer');
  const isFarmer = role === 'farmer';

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

        <RoleSwitch value={role} onChange={setRole} />

        <form onSubmit={(e) => e.preventDefault()}>
          <Stack gap="md">
            <TextInput
              size="md"
              label={t('login.signUp.displayName.label')}
              description={t('login.signUp.displayName.description')}
              placeholder={t('login.signUp.displayName.placeholder')}
              autoComplete="nickname"
              leftSection={<User size={18} />}
            />

            {isFarmer && (
              <TextInput
                size="md"
                label={t('login.signUp.farmName.label')}
                placeholder={t('login.signUp.farmName.placeholder')}
                autoComplete="organization"
                leftSection={<Tractor size={18} />}
              />
            )}

            <TextInput
              size="md"
              label={t('login.fields.email.label')}
              type="email"
              placeholder={t('login.fields.email.placeholder')}
              autoComplete="email"
              leftSection={<Mail size={18} />}
            />
            <PasswordInput
              size="md"
              label={t('login.fields.password.label')}
              placeholder={t('login.signUp.passwordPlaceholder')}
              autoComplete="new-password"
              leftSection={<Lock size={18} />}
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
