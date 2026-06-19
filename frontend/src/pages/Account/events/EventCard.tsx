import { useState } from 'react';
import { Anchor, Button, Card, Group, Text } from '@mantine/core';
import { ExternalLink, LogOut } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { MyEvent } from '../../../types/models';
import { buildEventPath } from '../../Events/slug';
import { buildFarmerPath } from '../../Farmer/slug';
import { EventSummary } from './EventSummary';
import classes from './MyEventsList.module.css';

/**
 * Karta wydarzenia „biorę udział" — tylko do odczytu, ze stopką akcji: „Zobacz wydarzenie"
 * (publiczna strona) i „Zrezygnuj" (`onLeave`, gdy podane). `showOrganizer` dokłada linijkę
 * organizatora pod opisem. Korpus współdzielony z „Organizuję" przez EventSummary.
 */
export const EventCard = ({
  event,
  showOrganizer,
  onLeave,
}: {
  event: MyEvent;
  showOrganizer?: boolean;
  onLeave?: (id: number) => Promise<void>;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const leave = async () => {
    if (!onLeave) return;
    setBusy(true);
    try {
      await onLeave(event.id);
    } catch {
      /* błąd pokazany w hooku */
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card withBorder radius="lg" padding="md">
      <EventSummary
        title={event.title}
        description={event.description}
        coverUrl={event.coverUrl}
        startsAt={event.startsAt}
        endsAt={event.endsAt}
        subtitle={
          showOrganizer && (
            <Text fz="xs" c="dimmed" mt={4} ta="right" fw={600}>
              {t('account.events.organizerLabel')}:{' '}
              <Anchor
                component={Link}
                to={buildFarmerPath(event.organizerId, event.organizerName)}
                c="forest.7"
                fw={600}
                inherit
              >
                {event.organizerName}
              </Anchor>
            </Text>
          )
        }
      />

      <Card.Section withBorder mt="md" className={classes.footer}>
        <Group gap={4} justify="flex-end" wrap="wrap">
          <Button
            size="compact-sm"
            variant="subtle"
            color="forest.8"
            leftSection={<ExternalLink size={16} />}
            onClick={() => navigate(buildEventPath(event.id, event.title))}
          >
            {t('account.events.list.viewEvent')}
          </Button>
          {onLeave && (
            <Button
              size="compact-sm"
              variant="subtle"
              color="red"
              loading={busy}
              leftSection={<LogOut size={16} />}
              onClick={() => void leave()}
            >
              {t('account.events.list.leave')}
            </Button>
          )}
        </Group>
      </Card.Section>
    </Card>
  );
};
