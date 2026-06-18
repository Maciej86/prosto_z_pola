import { useTranslation } from 'react-i18next';
import { Button, Group, Stack, Tabs, Text, Title } from '@mantine/core';
import { Link } from 'react-router-dom';
import { CalendarX, Plus } from 'lucide-react';
import type { Event } from '../../../types/models';
import { useEvents } from './useEvents';
import { EventCard } from './EventCard';
import { ListLoader, EmptyState } from '../shared/ListStates';

/** Lista wydarzeń + pusta lista. `showOrganizer` na liście „biorę udział". */
const EventList = ({
  events,
  showOrganizer,
  emptyMessage,
}: {
  events: Event[];
  showOrganizer?: boolean;
  emptyMessage: string;
}) => {
  if (events.length === 0) {
    return <EmptyState icon={<CalendarX size={28} />} message={emptyMessage} />;
  }
  return (
    <Stack gap="md">
      {events.map((e) => (
        <EventCard key={e.id} event={e} showOrganizer={showOrganizer} />
      ))}
    </Stack>
  );
};

/**
 * Wydarzenia (`/konto/wydarzenia`). Rolnik: dwie zakładki (organizuję / biorę udział).
 * Klient: jedna lista (biorę udział). Sort: od najwcześniej rozpoczynających się.
 */
export const EventsPage = () => {
  const { t } = useTranslation();
  const { isFarmer, attending, organized, loading } = useEvents();

  return (
    <Stack gap="lg" maw={760}>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <div>
          <Title order={2} c="forest.9">
            {t('account.events.title')}
          </Title>
          <Text c="dimmed" mt={4}>
            {t('account.events.lead')}
          </Text>
        </div>
        {isFarmer && (
          <Button
            component={Link}
            to="/konto/wydarzenia/nowe"
            color="tomato"
            radius="xl"
            leftSection={<Plus size={16} />}
          >
            {t('account.events.addCta')}
          </Button>
        )}
      </Group>

      {loading ? (
        <ListLoader />
      ) : isFarmer ? (
        <Tabs defaultValue="organized" color="forest" keepMounted={false}>
          <Tabs.List mb="md">
            <Tabs.Tab value="organized">{t('account.events.tabs.organized')}</Tabs.Tab>
            <Tabs.Tab value="attending">{t('account.events.tabs.attending')}</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="organized">
            <EventList events={organized} emptyMessage={t('account.events.empty.organized')} />
          </Tabs.Panel>
          <Tabs.Panel value="attending">
            <EventList
              events={attending}
              showOrganizer
              emptyMessage={t('account.events.empty.attending')}
            />
          </Tabs.Panel>
        </Tabs>
      ) : (
        <EventList
          events={attending}
          showOrganizer
          emptyMessage={t('account.events.empty.attending')}
        />
      )}
    </Stack>
  );
};
