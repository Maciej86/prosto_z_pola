import { useState } from 'react';
import { Link } from 'react-router-dom';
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
  const [role, setRole] = useState<Role>('farmer');

  return (
    <AuthLayout>
      <Stack gap="lg">
        <div>
          <Text tt="uppercase" fw={600} fz="xs" c="tomato.6">
            Witaj ponownie
          </Text>
          <Title order={2} mt={4} mb={6}>
            Zaloguj się do konta
          </Title>
          <Text c="dimmed" fz="sm">
            Jeszcze nie sprzedajesz z nami?{' '}
            <Anchor component={Link} to="/rejestracja" c="tomato.6" fw={600}>
              Załóż konto rolnika
            </Anchor>
          </Text>
        </div>

        <RoleSwitch value={role} onChange={setRole} />

        <form onSubmit={(e) => e.preventDefault()}>
          <Stack gap="md">
            <TextInput
              size="md"
              label="Adres e‑mail"
              type="email"
              placeholder="jan.kowalski@gospodarstwo.pl"
              autoComplete="email"
              leftSection={<Mail size={18} />}
            />
            <PasswordInput
              size="md"
              label="Hasło"
              placeholder="••••••••"
              autoComplete="current-password"
              leftSection={<Lock size={18} />}
            />

            <Group justify="space-between">
              <Checkbox defaultChecked label="Zapamiętaj mnie" size="sm" />
              <Anchor href="#" c="tomato.6" fw={600} fz="sm">
                Nie pamiętam hasła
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
              Zaloguj się
            </Button>
          </Stack>
        </form>

        <Text c="dimmed" fz="xs" ta="center">
          Logując się, akceptujesz{' '}
          <Anchor href="#" c="tomato.6" fw={600} inherit>
            Regulamin
          </Anchor>{' '}
          i 
          <Anchor href="#" c="tomato.6" fw={600} inherit>
            Politykę prywatności
          </Anchor>
          .
        </Text>
      </Stack>
    </AuthLayout>
  );
};
