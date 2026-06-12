import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import {
  Anchor,
  Button,
  Checkbox,
  Group,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { RoleSwitch, type Role } from './RoleSwitch';
import classes from './Auth.module.css';

/**
 * Widok logowania (układ z theme/logowanie.html, na razie BEZ logiki —
 * logikę auth wyniesiemy do hooka useAuth w kolejnym kroku).
 */
export const LoginPage = () => {
  const { t } = useTranslation('auth');
  const [role, setRole] = useState<Role>('farmer');

  return (
    <AuthLayout>
      <Stack gap="lg">
        <div>
          <Text tt="uppercase" fw={600} fz="xs" c="tomato.6">
            {t('login.eyebrow')}
          </Text>
          <Title order={2} mt={4} mb={6}>
            {t('login.title')}
          </Title>
          <Text c="dimmed" fz="sm">
            <Trans
              ns="auth"
              i18nKey="login.noAccount"
              components={{
                lnk: <Anchor component={Link} to="/rejestracja" c="tomato.6" fw={600} />,
              }}
            />
          </Text>
        </div>

        <RoleSwitch value={role} onChange={setRole} />

        <form onSubmit={(e) => e.preventDefault()}>
          <Stack gap="md">
            <TextInput
              size="md"
              label={t('fields.email.label')}
              type="email"
              placeholder={t('fields.email.placeholder')}
              autoComplete="email"
              leftSection={<Mail size={18} />}
            />
            <PasswordInput
              size="md"
              label={t('fields.password.label')}
              placeholder={t('login.passwordPlaceholder')}
              autoComplete="current-password"
              leftSection={<Lock size={18} />}
            />

            <Group justify="space-between">
              <Checkbox defaultChecked label={t('login.remember')} size="sm" />
              <Anchor href="#" c="tomato.6" fw={600} fz="sm">
                {t('login.forgot')}
              </Anchor>
            </Group>

            <Button
              type="submit"
              fullWidth
              size="md"
              radius="xl"
              color="tomato.6"
              className={classes.primaryBtn}
              rightSection={<ArrowRight size={18} />}
            >
              {t('login.submit')}
            </Button>
          </Stack>
        </form>

        <Text c="dimmed" fz="xs" ta="center">
          <Trans
            ns="auth"
            i18nKey="login.legal"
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
