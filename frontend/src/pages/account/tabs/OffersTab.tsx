import { useTranslation } from 'react-i18next';
import { NavLink as RouterNavLink } from 'react-router-dom';
import {
  Alert,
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
import { notifications } from '@mantine/notifications';
import { Eye, EyeOff, Plus, SquarePen, Trash2 } from 'lucide-react';
import { useMyOffers } from '../useMyOffers';
import type { OfferListItem, OfferStatus } from '../../../types/models';
import { ICON_CRATE, ICON_SELF } from '../pickupIcons';
import classes from '../OffersTab.module.css';

const STATUS_COLOR: Record<OfferStatus, string> = {
  draft: 'gray',
  scheduled: 'blue',
  active: 'forest',
  archived: 'yellow',
  finished: 'tomato',
};

const OfferCard = ({ offer }: { offer: OfferListItem }) => {
  const { t } = useTranslation();
  // Ukryj/Usuń to akcje statusów z Podkroku ③ (wymagają backendu) — na razie placeholder.
  const soon = () => notifications.show({ color: 'yellow', message: t('offers.list.soon') });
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
          {offer.description && (
            // Opis jest sanityzowany na zapisie (backend: sanitizeDescription, biała
            // lista tagów), więc renderowanie HTML jest bezpieczne.
            <div className={classes.desc} dangerouslySetInnerHTML={{ __html: offer.description }} />
          )}
          <Group gap="md" mt={6}>
            {offer.pickupCrate && offer.priceCrate !== null && (
              <Text fz="sm">
                {ICON_CRATE} {t('offers.list.priceCrate', { price: offer.priceCrate.toFixed(2) })}
              </Text>
            )}
            {offer.pickupSelfHarvest && offer.priceSelfHarvest !== null && (
              <Text fz="sm">
                {ICON_SELF} {t('offers.list.priceSelfHarvest', { price: offer.priceSelfHarvest.toFixed(2) })}
              </Text>
            )}
          </Group>
        </div>
        <Badge
          color={STATUS_COLOR[offer.status]}
          variant={offer.status === 'active' ? 'filled' : 'light'}
          style={{ flexShrink: 0 }}
        >
          {t(`offers.status.${offer.status}`)}
        </Badge>
      </Group>
      <Card.Section withBorder mt="md" className={classes.footer}>
        <Group gap={4} justify="flex-end" wrap="wrap">
          <Button
            component={RouterNavLink}
            to={`/oferta/${offer.id}`}
            size="compact-sm"
            variant="subtle"
            color="forest.8"
            leftSection={<Eye size={16} />}
          >
            {t('offers.list.preview')}
          </Button>
          <Button
            component={RouterNavLink}
            to={`/konto/oferty/${offer.id}/edytuj`}
            size="compact-sm"
            variant="subtle"
            color="forest.8"
            leftSection={<SquarePen size={16} />}
          >
            {t('offers.list.edit')}
          </Button>
          <Button
            size="compact-sm"
            variant="subtle"
            color="forest.8"
            leftSection={<EyeOff size={16} />}
            onClick={soon}
          >
            {t('offers.list.hide')}
          </Button>
          <Button
            size="compact-sm"
            variant="subtle"
            color="red"
            leftSection={<Trash2 size={16} />}
            onClick={soon}
          >
            {t('offers.list.delete')}
          </Button>
        </Group>
      </Card.Section>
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
