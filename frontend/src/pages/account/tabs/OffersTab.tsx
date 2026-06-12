import { useTranslation } from 'react-i18next';
import { NavLink as RouterNavLink } from 'react-router-dom';
import { Button, Card, Group, Stack, Text, Title } from '@mantine/core';
import { Plus } from 'lucide-react';

/**
 * Lista ofert rolnika. „Dodaj ofertę" to przycisk TUTAJ (nie pozycja menu) →
 * prowadzi do `/konto/oferty/nowa`. Faza szkieletu: nagłówek z przyciskiem +
 * placeholder pustej listy.
 */
export const OffersTab = () => {
  const { t } = useTranslation();

  return (
    <Stack gap="lg" maw={760}>
      <Group justify="space-between" align="flex-end" wrap="nowrap">
        <div>
          <Title order={2} c="forest.9">
            {t('account.offers.title')}
          </Title>
          <Text c="dimmed" mt={4}>
            {t('account.offers.lead')}
          </Text>
        </div>
        <Button
          component={RouterNavLink}
          to="/konto/oferty/nowa"
          color="tomato"
          radius="xl"
          leftSection={<Plus size={18} />}
          style={{ flexShrink: 0 }}
        >
          {t('account.offers.addCta')}
        </Button>
      </Group>

      <Card withBorder radius="lg" padding="xl" style={{ borderStyle: 'dashed' }}>
        <Text c="dimmed" ta="center" fz="sm">
          {t('account.offers.empty')}
        </Text>
      </Card>
    </Stack>
  );
};
