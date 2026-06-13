import { useTranslation } from 'react-i18next';
import { Stack, Text, Title } from '@mantine/core';
import { ProfileSection } from './ProfileSection';
import { PasswordSection } from './PasswordSection';
import { DangerZoneSection } from './DangerZoneSection';

/** Ustawienia konta (`/konto/ustawienia`): profil, hasło, usunięcie konta. */
export const SettingsPage = () => {
  const { t } = useTranslation();
  return (
    <Stack gap="lg" maw={680}>
      <div>
        <Title order={2} c="forest.9">
          {t('account.settings.title')}
        </Title>
        <Text c="dimmed" mt={4}>
          {t('account.settings.lead')}
        </Text>
      </div>
      <ProfileSection />
      <PasswordSection />
      <DangerZoneSection />
    </Stack>
  );
};
