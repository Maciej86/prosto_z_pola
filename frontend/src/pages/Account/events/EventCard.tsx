import { Badge, Card, Group, Stack, Text } from '@mantine/core';
import { CalendarCheck, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Event } from '../../../types/models';
import { formatDateTime } from '../../../core/format/datetime';

/**
 * Karta pojedynczego wydarzenia. `showOrganizer` pokazuje, kto organizuje —
 * używane na liście „biorę udział" (na liście „organizuję" to zbędne).
 */
export const EventCard = ({ event, showOrganizer }: { event: Event; showOrganizer?: boolean }) => {
  const { t } = useTranslation();

  return (
    <Card withBorder radius="lg" padding="lg">
      <Stack gap={8}>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Text fw={600} c="forest.9">
            {event.title}
          </Text>
          <Badge color="forest" variant="light" leftSection={<CalendarCheck size={12} />}>
            {formatDateTime(event.startsAt)}
          </Badge>
        </Group>

        {event.description && (
          <Text fz="sm" c="dimmed">
            {event.description}
          </Text>
        )}

        <Group gap="lg" fz="xs" c="dimmed">
          {event.locationName && (
            <Group gap={4} wrap="nowrap">
              <MapPin size={13} />
              <Text fz="xs">{event.locationName}</Text>
            </Group>
          )}
          {showOrganizer && (
            <Text fz="xs">
              {t('account.events.organizerLabel')}: {event.organizerName}
            </Text>
          )}
        </Group>
      </Stack>
    </Card>
  );
};
