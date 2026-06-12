import { useState } from 'react';
import { Link } from 'react-router-dom';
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
  const [role, setRole] = useState<Role>('farmer');
  const isFarmer = role === 'farmer';

  return (
    <AuthLayout>
      <Stack gap="lg">
        <div>
          <Text tt="uppercase" fw={600} fz="xs" c="tomato.6">
            Dołącz do&nbsp;nas
          </Text>
          <Title order={2} mt={4} mb={6}>
            Załóż konto
          </Title>
          <Text c="dimmed" fz="sm">
            Masz już konto?{' '}
            <Anchor component={Link} to="/logowanie" c="tomato.6" fw={600}>
              Zaloguj się
            </Anchor>
          </Text>
        </div>

        <RoleSwitch value={role} onChange={setRole} />

        <form onSubmit={(e) => e.preventDefault()}>
          <Stack gap="md">
            <TextInput
              size="md"
              label="Nazwa wyświetlana"
              description="Twój publiczny nick — widoczny w ofertach i ocenach."
              placeholder="np. Jasiek z Mazur"
              autoComplete="nickname"
              leftSection={<User size={18} />}
            />

            {isFarmer && (
              <TextInput
                size="md"
                label="Nazwa gospodarstwa"
                placeholder="np. Gospodarstwo Pod Lipą"
                autoComplete="organization"
                leftSection={<Tractor size={18} />}
              />
            )}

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
              placeholder="min. 8 znaków"
              autoComplete="new-password"
              leftSection={<Lock size={18} />}
            />

            <Checkbox
              size="sm"
              label={
                <Text fz="sm">
                  Akceptuję{' '}
                  <Anchor href="#" c="tomato.6" fw={600} inherit>
                    Regulamin
                  </Anchor>{' '}
                  i&nbsp;
                  <Anchor href="#" c="tomato.6" fw={600} inherit>
                    Politykę prywatności
                  </Anchor>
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
              {isFarmer ? 'Załóż konto rolnika' : 'Załóż konto klienta'}
            </Button>
          </Stack>
        </form>
      </Stack>
    </AuthLayout>
  );
};
