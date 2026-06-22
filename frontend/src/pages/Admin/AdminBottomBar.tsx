import { useTranslation } from 'react-i18next';
import { NavLink as RouterNavLink } from 'react-router-dom';
import { Group, UnstyledButton, Text } from '@mantine/core';
import { LayoutDashboard } from 'lucide-react';

/**
 * Dolny pasek panelu admina — TYLKO telefon. Na etapie Fundamentu aktywny jest jeden
 * moduł (Przegląd), więc pasek ma na razie jeden skrót; rozbuduje się z modułami.
 */
export const AdminBottomBar = () => {
  const { t } = useTranslation();
  return (
    <Group h="100%" px="md" justify="space-around" align="center">
      <UnstyledButton component={RouterNavLink} to="/admin" end>
        <Group gap={4} align="center">
          <LayoutDashboard size={20} />
          <Text size="sm">{t('admin.nav.overview')}</Text>
        </Group>
      </UnstyledButton>
    </Group>
  );
};
