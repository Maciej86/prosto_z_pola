import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink as RouterNavLink } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  Center,
  Group,
  Image,
  Loader,
  Modal,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { ArchiveRestore, Eye, EyeOff, Plus, SquarePen, Trash2 } from 'lucide-react';
import { useMyOffers } from './useMyOffers';
import { useAuth } from '../../../core/auth/auth';
import { OfferCard as OfferClientCard } from '../../../components/OfferCard';
import type { OfferListItem, OfferStatus } from '../../../types/models';
import { assetUrl, thumbUrlOf } from '../../../api/uploads';
import { ICON_CRATE, ICON_SELF } from '../../../components/pickupIcons';
import classes from './OffersList.module.css';

// Data automatycznego zamknięcia (z expires_at) po polsku, np. „20 czerwca 2026".
const dateFmt = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtCloseDate = (iso: string) => dateFmt.format(new Date(iso));

const STATUS_COLOR: Record<OfferStatus, string> = {
  draft: 'gray',
  scheduled: 'blue',
  active: 'forest',
  archived: 'yellow',
  finished: 'tomato',
};

/** Modal potwierdzenia operacji (ukryj/usuń). */
const ConfirmModal = ({
  opened,
  onClose,
  title,
  body,
  confirmLabel,
  confirmColor,
  loading,
  onConfirm,
}: {
  opened: boolean;
  onClose: () => void;
  title: string;
  body: string;
  confirmLabel: string;
  confirmColor: string;
  loading: boolean;
  onConfirm: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Modal opened={opened} onClose={onClose} title={title} centered radius="lg" size="sm">
      <Text fz="sm" c="dimmed">
        {body}
      </Text>
      <Group justify="flex-end" mt="lg">
        <Button variant="default" radius="xl" disabled={loading} onClick={onClose}>
          {t('offers.list.cancel')}
        </Button>
        <Button color={confirmColor} radius="xl" loading={loading} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </Group>
    </Modal>
  );
};

const OfferCard = ({
  offer,
  onArchive,
  onRestore,
  onDelete,
}: {
  offer: OfferListItem;
  onArchive: (id: number) => Promise<void>;
  onRestore: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [previewOpen, preview] = useDisclosure(false);
  const [hideOpen, hideModal] = useDisclosure(false);
  const [deleteOpen, deleteModal] = useDisclosure(false);
  const [busy, setBusy] = useState(false);

  // Wykonuje akcję; na sukces zamyka modal, na błąd zostawia otwarty (błąd
  // zgłasza już hook przez notyfikację) — użytkownik może spróbować ponownie.
  const confirm = async (action: () => Promise<void>, close: () => void) => {
    setBusy(true);
    try {
      await action();
      close();
    } catch {
      /* błąd pokazany w hooku */
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card withBorder radius="lg" padding="md">
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <div style={{ minWidth: 0 }}>
          <Group gap={6} wrap="nowrap">
            {offer.categoryIcon && offer.photos.length === 0 && <span>{offer.categoryIcon}</span>}
            <Text fw={600} c="forest.9" truncate>
              {offer.title}
            </Text>
          </Group>
          <Text fz="sm" c="dimmed">
            {offer.categoryName} · {offer.unitName}
          </Text>
          {/* Wszystkie zdjęcia oferty — nad opisem; pierwsze (główne) z ramką. */}
          {offer.photos.length > 0 && (
            <Group gap="xs" mt="xs" mb="md">
              {offer.photos.map((url, i) => (
                <Image
                  key={url}
                  src={assetUrl(thumbUrlOf(url))}
                  w={72}
                  h={72}
                  radius="md"
                  fit="cover"
                  style={{ outline: i === 0 ? '2px solid var(--mantine-color-tomato-6)' : undefined }}
                />
              ))}
            </Group>
          )}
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
            {offer.quantityAvailable !== null && (
              <Text fz="sm" c="dimmed">
                {t('offers.list.quantity', { qty: offer.quantityAvailable.toLocaleString('pl-PL') })}
              </Text>
            )}
          </Group>
        </div>
        <Stack gap={4} align="flex-end" style={{ flexShrink: 0 }}>
          <Badge
            color={STATUS_COLOR[offer.status]}
            variant={offer.status === 'active' ? 'filled' : 'light'}
          >
            {t(`offers.status.${offer.status}`)}
          </Badge>
          {offer.status === 'archived' &&
            (offer.archivedReason === 'expired' || offer.archivedReason === 'sold_out') && (
              <Badge color="gray" variant="outline" size="sm" tt="none" fw={500}>
                {t('offers.list.autoClosed')}
              </Badge>
            )}
        </Stack>
      </Group>

      {offer.isModerated && (
        <Alert color="tomato" variant="light" mt="sm" radius="md">
          {t('offers.list.moderatedBanner')}
        </Alert>
      )}

      <Card.Section withBorder mt="md" className={classes.footer}>
        {offer.status === 'active' && offer.expiresAt && (
          <Text fz="xs" c="dimmed" ta="right" mb={6}>
            {t('offers.list.autoCloseAt', { date: fmtCloseDate(offer.expiresAt) })}
          </Text>
        )}
        <Group gap={4} justify="flex-end" wrap="wrap">
          <Button
            size="compact-sm"
            variant="subtle"
            color="forest.8"
            leftSection={<Eye size={16} />}
            onClick={preview.open}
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
          {offer.status === 'archived' ? (
            <Button
              size="compact-sm"
              variant="subtle"
              color="forest.8"
              loading={busy}
              disabled={offer.isModerated}
              leftSection={<ArchiveRestore size={16} />}
              onClick={() => void confirm(() => onRestore(offer.id), () => {})}
            >
              {t('offers.list.restore')}
            </Button>
          ) : (
            <Button
              size="compact-sm"
              variant="subtle"
              color="forest.8"
              leftSection={<EyeOff size={16} />}
              onClick={hideModal.open}
            >
              {t('offers.list.hide')}
            </Button>
          )}
          <Button
            size="compact-sm"
            variant="subtle"
            color="red"
            leftSection={<Trash2 size={16} />}
            onClick={deleteModal.open}
          >
            {t('offers.list.delete')}
          </Button>
        </Group>
      </Card.Section>

      {/* Podgląd „jak u klienta" */}
      <Modal
        opened={previewOpen}
        onClose={preview.close}
        title={t('offers.list.previewTitle')}
        centered
        radius="lg"
        size="sm"
      >
        <OfferClientCard
          inert
          data={{
            title: offer.title,
            categoryIcon: offer.categoryIcon,
            categoryName: offer.categoryName,
            unitName: offer.unitName,
            pickupCrate: offer.pickupCrate,
            priceCrate: offer.priceCrate,
            pickupSelfHarvest: offer.pickupSelfHarvest,
            priceSelfHarvest: offer.priceSelfHarvest,
            farmName: user?.farmName ?? user?.displayName ?? null,
            photos: offer.photos,
            description: offer.description,
          }}
        />
        <Text c="dimmed" fz="xs" ta="center" mt="sm">
          {t('offers.form.preview.note')}
        </Text>
      </Modal>

      <ConfirmModal
        opened={hideOpen}
        onClose={hideModal.close}
        title={t('offers.list.hideConfirm.title')}
        body={t('offers.list.hideConfirm.body')}
        confirmLabel={t('offers.list.hideConfirm.confirm')}
        confirmColor="forest.7"
        loading={busy}
        onConfirm={() => void confirm(() => onArchive(offer.id), hideModal.close)}
      />
      <ConfirmModal
        opened={deleteOpen}
        onClose={deleteModal.close}
        title={t('offers.list.deleteConfirm.title')}
        body={t('offers.list.deleteConfirm.body')}
        confirmLabel={t('offers.list.deleteConfirm.confirm')}
        confirmColor="red"
        loading={busy}
        onConfirm={() => void confirm(() => onDelete(offer.id), deleteModal.close)}
      />
    </Card>
  );
};

export const OffersList = () => {
  const { t } = useTranslation();
  const { offers, loading, errorKey, archive, restore, remove } = useMyOffers();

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
          {t(errorKey as never)}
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
            <OfferCard
              key={o.id}
              offer={o}
              onArchive={archive}
              onRestore={restore}
              onDelete={remove}
            />
          ))}
        </Stack>
      )}
    </Stack>
  );
};
