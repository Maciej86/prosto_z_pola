import { useTranslation } from 'react-i18next';
import { Stack, Title, Text } from '@mantine/core';

/** Strona startowa panelu admina (placeholder — bez danych; statystyki to Punkt 5). */
export const AdminOverviewPage = () => {
  const { t } = useTranslation();
  return (
    <Stack gap="sm">
      <Title order={2}>{t('admin.overview.title')}</Title>
      <Text c="dimmed" maw={640}>{t('admin.overview.lead')}</Text>
    </Stack>
  );
};
