import { useTranslation } from 'react-i18next';
import { Button, Group, Stack, Tabs, Text, Title } from '@mantine/core';
import { Link } from 'react-router-dom';
import { CalendarX, Plus } from 'lucide-react';
import type { MyEvent } from '../../../types/models';
import { useEvents } from './useEvents';
import { useRole } from '../../../core/auth/useRole';
import { EventCard } from './EventCard';
import { EventStatusSelect } from './EventStatusSelect';
import { ListLoader, EmptyState } from '../shared/ListStates';
import { LoadMoreButton } from '../../../components/LoadMoreButton';
import { MyEventsList } from './MyEventsList';

/** Lista wydarzeń + pusta lista. `showOrganizer` na liście „biorę udział". */
const EventList = ({
  events,
  showOrganizer,
  emptyMessage,
  onLeave,
}: {
  events: MyEvent[];
  showOrganizer?: boolean;
  emptyMessage: string;
  onLeave: (id: number) => Promise<void>;
}) => {
  if (events.length === 0) {
    return <EmptyState icon={<CalendarX size={28} />} message={emptyMessage} />;
  }
  return (
    <Stack gap="md">
      {events.map((e) => (
        <EventCard key={e.id} event={e} showOrganizer={showOrganizer} onLeave={onLeave} />
      ))}
    </Stack>
  );
};

/**
 * Wydarzenia (`/konto/wydarzenia`). Rolnik: dwie zakładki (organizuję / biorę udział).
 * Klient: jedna lista (biorę udział) z filtrem statusu + paginacją kursorową „Pokaż więcej".
 */
export const EventsPage = () => {
  const { t } = useTranslation();
  const { isFarmer } = useRole();
  const { attending, filter, setFilter, leave } = useEvents();

  // Sekcja „Biorę udział": filtr statusu → lista → „Pokaż więcej" (wzór listy rezerwacji).
  const attendingSection = (
    <>
      <EventStatusSelect value={filter} onChange={setFilter} />
      {attending.loading ? (
        <ListLoader />
      ) : (
        <EventList
          events={attending.items}
          showOrganizer
          onLeave={leave}
          emptyMessage={t('account.events.empty.attending')}
        />
      )}
      <LoadMoreButton
        hasMore={attending.hasMore}
        loading={attending.loadingMore}
        onClick={attending.loadMore}
        label={t('account.events.loadMore')}
      />
    </>
  );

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

      {isFarmer ? (
        <Tabs defaultValue="organized" color="forest" keepMounted={false}>
          <Tabs.List mb="md">
            <Tabs.Tab value="organized">{t('account.events.tabs.organized')}</Tabs.Tab>
            <Tabs.Tab value="attending">{t('account.events.tabs.attending')}</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="organized">
            <MyEventsList emptyMessage={t('account.events.empty.organized')} />
          </Tabs.Panel>
          <Tabs.Panel value="attending">{attendingSection}</Tabs.Panel>
        </Tabs>
      ) : (
        attendingSection
      )}
    </Stack>
  );
};
