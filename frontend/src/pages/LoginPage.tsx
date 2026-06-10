import { useState } from 'react';
import {
  Anchor,
  Button,
  Center,
  Paper,
  PasswordInput,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';

// Widok logowania (na razie bez logiki — logikę auth wyniesiemy do useAuth).
export const LoginPage = () => {
  const [role, setRole] = useState('farmer');

  return (
    <Center mih="100vh" p="md">
      <Paper w={420} maw="100%" p="xl" radius="lg" withBorder bg="#FBF8F0">
        <Stack gap="md">
          <div>
            <Text tt="uppercase" fw={600} fz="xs" c="tomato.6" mb={4}>
              Witaj ponownie
            </Text>
            <Title order={2}>Zaloguj się do konta</Title>
          </div>

          <SegmentedControl
            value={role}
            onChange={setRole}
            data={[
              { label: '🌾 Rolnik', value: 'farmer' },
              { label: '🧺 Klient', value: 'customer' },
            ]}
            radius="xl"
          />

          <TextInput label="Adres e‑mail" placeholder="jan@gospodarstwo.pl" type="email" />
          <PasswordInput label="Hasło" placeholder="••••••••" />

          <Button fullWidth size="md" radius="xl" mt="xs">
            Zaloguj się →
          </Button>

          <Text c="dimmed" fz="sm" ta="center">
            Nie masz konta? <Anchor c="tomato.6">Załóż konto rolnika</Anchor>
          </Text>
        </Stack>
      </Paper>
    </Center>
  );
};
