import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { buildEventPath } from '../../Events/slug';
import {
  Alert, Button, Card, Center, Group, Loader, Modal, Stack, Text,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { ExternalLink, Eye, EyeOff, SquarePen, Trash2 } from 'lucide-react';
import { useMyEvents } from './useMyEvents';
import { EventSummary } from './EventSummary';
import type { MyEvent } from '../../../types/models';
import { forestModalHeaderStyles } from '../../../components/forestModalStyles';
import classes from './MyEventsList.module.css';

/** Modal potwierdzenia (Ukryj/Usuń) — wspólny zielony nagłówek. */
const ConfirmModal = ({
  opened, onClose, title, body, confirmLabel, confirmColor, loading, onConfirm,
}: {
  opened: boolean; onClose: () => void; title: string; body: string;
  confirmLabel: string; confirmColor: string; loading: boolean; onConfirm: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Modal opened={opened} onClose={onClose} title={title} centered radius="lg" size="sm"
      styles={forestModalHeaderStyles}>
      <Text fz="sm" c="dimmed">{body}</Text>
      <Group justify="flex-end" mt="lg">
        <Button variant="default" radius="xl" disabled={loading} onClick={onClose}>
          {t('account.events.list.cancel')}
        </Button>
        <Button color={confirmColor} radius="xl" loading={loading} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </Group>
    </Modal>
  );
};

const MyEventCard = ({
  event, onHide, onShow, onDelete,
}: {
  event: MyEvent;
  onHide: (id: number) => Promise<void>;
  onShow: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [hideOpen, hideModal] = useDisclosure(false);
  const [deleteOpen, deleteModal] = useDisclosure(false);
  const [busy, setBusy] = useState(false);

  const confirm = async (action: () => Promise<void>, close: () => void) => {
    setBusy(true);
    try { await action(); close(); } catch { /* błąd pokazany w hooku */ }
    finally { setBusy(false); }
  };

  return (
    <Card withBorder radius="lg" padding="md">
      <EventSummary
        title={event.title}
        description={event.description}
        coverUrl={event.coverUrl}
        startsAt={event.startsAt}
        endsAt={event.endsAt}
        hidden={event.hidden}
      />

      {event.isModerated && (
        <Alert color="tomato" variant="light" mt="sm" radius="md">
          {t('account.events.list.moderatedBanner')}
        </Alert>
      )}

      <Card.Section withBorder mt="md" className={classes.footer}>
        <Group gap={4} justify="flex-end" wrap="wrap">
          <Button
            size="compact-sm"
            variant="subtle"
            color="forest.8"
            leftSection={<ExternalLink size={16} />}
            onClick={() => navigate(buildEventPath(event.id, event.title))}
          >
            {t('account.events.list.preview')}
          </Button>
          <Button component={Link} to={`/konto/wydarzenia/${event.id}/edytuj`}
            size="compact-sm" variant="subtle" color="forest.8" leftSection={<SquarePen size={16} />}>
            {t('account.events.list.edit')}
          </Button>
          {event.hidden ? (
            <Button size="compact-sm" variant="subtle" color="forest.8" loading={busy}
              disabled={event.isModerated}
              leftSection={<Eye size={16} />}
              onClick={() => void confirm(() => onShow(event.id), () => {})}>
              {t('account.events.list.show')}
            </Button>
          ) : (
            <Button size="compact-sm" variant="subtle" color="forest.8"
              leftSection={<EyeOff size={16} />} onClick={hideModal.open}>
              {t('account.events.list.hide')}
            </Button>
          )}
          <Button size="compact-sm" variant="subtle" color="red"
            leftSection={<Trash2 size={16} />} onClick={deleteModal.open} disabled={busy}>
            {t('account.events.list.delete')}
          </Button>
        </Group>
      </Card.Section>

      <ConfirmModal opened={hideOpen} onClose={hideModal.close}
        title={t('account.events.list.hideConfirm.title')}
        body={t('account.events.list.hideConfirm.body')}
        confirmLabel={t('account.events.list.hideConfirm.confirm')}
        confirmColor="forest.7" loading={busy}
        onConfirm={() => void confirm(() => onHide(event.id), hideModal.close)} />
      <ConfirmModal opened={deleteOpen} onClose={deleteModal.close}
        title={t('account.events.list.deleteConfirm.title')}
        body={t('account.events.list.deleteConfirm.body')}
        confirmLabel={t('account.events.list.deleteConfirm.confirm')}
        confirmColor="red" loading={busy}
        onConfirm={() => void confirm(() => onDelete(event.id), deleteModal.close)} />
    </Card>
  );
};

/** Lista „Organizuję" (zarządcza). Pusta lista renderuje EmptyState w EventsPage. */
export const MyEventsList = ({ emptyMessage }: { emptyMessage: string }) => {
  const { t } = useTranslation();
  const { events, loading, errorKey, hide, show, remove } = useMyEvents();

  if (loading) {
    return <Center py="xl"><Loader color="tomato.6" /></Center>;
  }
  if (errorKey) {
    return <Alert color="tomato" variant="light">{t(errorKey as never)}</Alert>;
  }
  if (events.length === 0) {
    return (
      <Card withBorder radius="lg" padding="xl" style={{ borderStyle: 'dashed' }}>
        <Text c="dimmed" ta="center" fz="sm">{emptyMessage}</Text>
      </Card>
    );
  }
  return (
    <Stack gap="sm">
      {events.map((e) => (
        <MyEventCard key={e.id} event={e} onHide={hide} onShow={show} onDelete={remove} />
      ))}
    </Stack>
  );
};
