import { useTranslation } from 'react-i18next';
import { Button, Card, Center, Stack, Text, Title } from '@mantine/core';
import { LogOut } from 'lucide-react';
import { useAuth } from '../../core/auth/auth';

/**
 * Placeholder strony konta (trasa chroniona `/konto`). Na razie tylko potwierdza,
 * że jesteśmy zalogowani — docelowo rozbudujemy o ustawienia konta.
 */
export const AccountPage = () => {
  const { t } = useTranslation();
  const { user, logout } = useAuth();

  return (
    <Center mih="100vh" p="md">
      <Card withBorder radius="lg" padding="xl" maw={460} w="100%">
        <Stack gap="md" align="center" ta="center">
          <Title order={2}>{t('account.title')}</Title>
          {user && (
            <Text c="dimmed" fz="sm">
              {t('account.loggedInAs', { name: user.displayName, email: user.email })}
            </Text>
          )}
          <Text c="dimmed" fz="sm">
            {t('account.placeholder')}
          </Text>
          <Button
            color="tomato.6"
            radius="xl"
            leftSection={<LogOut size={18} />}
            onClick={() => void logout()}
          >
            {t('account.logout')}
          </Button>
        </Stack>
      </Card>
    </Center>
  );
};
