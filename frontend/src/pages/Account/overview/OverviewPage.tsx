import { useTranslation } from 'react-i18next';
import { Card, SimpleGrid, Stack, Text } from '@mantine/core';
import { ShoppingBasket, ClipboardList, ThumbsUp } from 'lucide-react';
import { TabPlaceholder } from '../TabPlaceholder';

/**
 * Pulpit startowy panelu. Faza szkieletu: trzy karty-skróty z wartościami „—"
 * (aktywne oferty / rezerwacje do potwierdzenia / reputacja). Dane podłączymy później.
 */
const cards = [
  { icon: ShoppingBasket, labelKey: 'account.overview.cards.offers' },
  { icon: ClipboardList, labelKey: 'account.overview.cards.reservations' },
  { icon: ThumbsUp, labelKey: 'account.overview.cards.reputation' },
] as const;

export const OverviewPage = () => {
  const { t } = useTranslation();

  return (
    <TabPlaceholder title={t('account.overview.title')} lead={t('account.overview.lead')}>
      <SimpleGrid cols={{ base: 1, sm: 3 }}>
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.labelKey} withBorder radius="lg" padding="lg">
              <Stack gap={6}>
                <Icon size={22} color="var(--mantine-color-forest-6)" />
                <Text fz={28} fw={700} c="forest.9">
                  —
                </Text>
                <Text fz="sm" c="dimmed">
                  {t(card.labelKey)}
                </Text>
              </Stack>
            </Card>
          );
        })}
      </SimpleGrid>
    </TabPlaceholder>
  );
};
