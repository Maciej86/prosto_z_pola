import { useTranslation } from 'react-i18next';
import { NavLink as RouterNavLink } from 'react-router-dom';
import {
  Alert,
  Anchor,
  Badge,
  Button,
  Card,
  Center,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { Plus } from 'lucide-react';
import { useMyOffers } from '../useMyOffers';
import type { OfferListItem, OfferStatus } from '../../../types/models';

const STATUS_COLOR: Record<OfferStatus, string> = {
  draft: 'gray',
  scheduled: 'blue',
  active: 'forest',
  archived: 'yellow',
  finished: 'tomato',
};

const OfferCard = ({ offer }: { offer: OfferListItem }) => {
  const { t } = useTranslation();
  return (
    <Card withBorder radius="lg" padding="md">
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <div style={{ minWidth: 0 }}>
          <Group gap={6} wrap="nowrap">
            {offer.categoryIcon && <span>{offer.categoryIcon}</span>}
            <Text fw={600} c="forest.9" truncate>
              {offer.title}
            </Text>
          </Group>
          <Text fz="sm" c="dimmed">
            {offer.categoryName} · {offer.unitName}
          </Text>
          <Group gap="md" mt={6}>
            {offer.pickupCrate && offer.priceCrate !== null && (
              <Text fz="sm">
                {t('offers.list.priceCrate', { price: offer.priceCrate.toFixed(2) })}
              </Text>
            )}
            {offer.pickupSelfHarvest && offer.priceSelfHarvest !== null && (
              <Text fz="sm">
                {t('offers.list.priceSelfHarvest', { price: offer.priceSelfHarvest.toFixed(2) })}
              </Text>
            )}
          </Group>
        </div>
        <Badge color={STATUS_COLOR[offer.status]} variant="light" style={{ flexShrink: 0 }}>
          {t(`offers.status.${offer.status}`)}
        </Badge>
      </Group>
      <Group justify="flex-end" mt="xs">
        <Anchor component={RouterNavLink} to={`/konto/oferty/${offer.id}/edytuj`} fz="sm">
          {t('offers.list.edit')}
        </Anchor>
      </Group>
    </Card>
  );
};

export const OffersTab = () => {
  const { t } = useTranslation();
  const { offers, loading, errorKey } = useMyOffers();

  return (
    <Stack gap="lg" maw={760}>
      <Group justify="space-between" align="flex-end" wrap="nowrap">
        <div>
          <Title order={2} c="forest.9">
            {t('offers.title')}
          </Title>
          <Text c="dimmed" mt={4}>
            {t('offers.lead')}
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
          {t('offers.addCta')}
        </Button>
      </Group>

      {loading && (
        <Center py="xl">
          <Loader color="tomato.6" />
        </Center>
      )}

      {!loading && errorKey && (
        <Alert color="tomato" variant="light">
          {t(errorKey)}
        </Alert>
      )}

      {!loading && !errorKey && offers.length === 0 && (
        <Card withBorder radius="lg" padding="xl" style={{ borderStyle: 'dashed' }}>
          <Text c="dimmed" ta="center" fz="sm">
            {t('offers.empty')}
          </Text>
        </Card>
      )}

      {!loading && !errorKey && offers.length > 0 && (
        <Stack gap="sm">
          {offers.map((o) => (
            <OfferCard key={o.id} offer={o} />
          ))}
        </Stack>
      )}
    </Stack>
  );
};
