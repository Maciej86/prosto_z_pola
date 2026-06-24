import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Center, Flex, Loader, Paper, Select, Stack, Tabs, Text, TextInput, Title } from '@mantine/core';
import { ModerationOfferRow } from './ModerationOfferRow';
import { ModerationEventRow } from './ModerationEventRow';
import { ModerationActionModal } from './ModerationActionModal';
import type { ModerationItem } from './ModerationActionModal';
import { useModerationOffers } from './useModerationOffers';
import { useModerationActions } from './useModerationActions';
import { useModerationEvents } from './useModerationEvents';
import { useModerationEventActions } from './useModerationEventActions';
import type { ModerationOffer, ModerationEvent, OfferStatus } from '../../../types/models';

type StatusFilter = 'all' | OfferStatus;
type VisibilityFilter = 'all' | 'visible' | 'hidden' | 'moderated';
type ActionKind = 'hide' | 'restore' | 'remove';

/** Zakładka Moderacja panelu admina — lista ofert i wydarzeń z filtrem i szukajką. */
export const AdminModerationPage = () => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<string | null>('offers');

  // --- Stan modala dla ofert ---
  const [offerPending, setOfferPending] = useState<{ action: ActionKind; offer: ModerationOffer } | null>(null);
  const offers = useModerationOffers();
  const offerActions = useModerationActions(offers.reload);
  const offerSubmitting = offerPending !== null && offerActions.busyId === offerPending.offer.id;

  // --- Stan modala dla wydarzeń ---
  const [eventPending, setEventPending] = useState<{ action: ActionKind; event: ModerationEvent } | null>(null);
  const events = useModerationEvents();
  const eventActions = useModerationEventActions(events.reload);
  const eventSubmitting = eventPending !== null && eventActions.busyId === eventPending.event.id;

  const offerInitialLoading = offers.loading && offers.items.length === 0;
  const eventInitialLoading = events.loading && events.items.length === 0;

  const handleOfferConfirm = async (reason: string) => {
    if (!offerPending) return;
    const { action, offer } = offerPending;
    if (action === 'hide') await offerActions.hide(offer.id, reason);
    else if (action === 'restore') await offerActions.restore(offer.id, reason);
    else await offerActions.remove(offer.id, reason);
    setOfferPending(null);
  };

  const handleEventConfirm = async (reason: string) => {
    if (!eventPending) return;
    const { action, event } = eventPending;
    if (action === 'hide') await eventActions.hide(event.id, reason);
    else if (action === 'restore') await eventActions.restore(event.id, reason);
    else await eventActions.remove(event.id, reason);
    setEventPending(null);
  };

  const statusData: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: t('admin.moderation.status.all') },
    { value: 'draft', label: t('admin.moderation.status.draft') },
    { value: 'active', label: t('admin.moderation.status.active') },
    { value: 'archived', label: t('admin.moderation.status.archived') },
    { value: 'finished', label: t('admin.moderation.status.finished') },
  ];

  const visibilityData: { value: VisibilityFilter; label: string }[] = [
    { value: 'all', label: t('admin.moderation.eventsList.visibility.all') },
    { value: 'visible', label: t('admin.moderation.eventsList.visibility.visible') },
    { value: 'hidden', label: t('admin.moderation.eventsList.visibility.hidden') },
    { value: 'moderated', label: t('admin.moderation.eventsList.visibility.moderated') },
  ];

  // Adaptacja ModerationOffer → ModerationItem (dla generycznego modala)
  const offerItem: ModerationItem | null = offerPending
    ? { id: offerPending.offer.id, title: offerPending.offer.title, ownerName: offerPending.offer.sellerName }
    : null;

  // Adaptacja ModerationEvent → ModerationItem (dla generycznego modala)
  const eventItem: ModerationItem | null = eventPending
    ? { id: eventPending.event.id, title: eventPending.event.title, ownerName: eventPending.event.organizerName }
    : null;

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>{t('admin.moderation.title')}</Title>
        <Text c="dimmed">{t('admin.moderation.lead')}</Text>
      </div>

      <Tabs value={activeTab} onChange={setActiveTab}>
        <Tabs.List>
          <Tabs.Tab value="offers">{t('admin.moderation.tabs.offers')}</Tabs.Tab>
          <Tabs.Tab value="events">{t('admin.moderation.tabs.events')}</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="offers" pt="md">
          <Stack gap="md">
            <Flex direction={{ base: 'column', sm: 'row' }} align={{ sm: 'flex-end' }} gap="sm">
              <Select
                value={offers.status}
                onChange={(v) => v && offers.setStatus(v as StatusFilter)}
                allowDeselect={false}
                disabled={offerInitialLoading}
                data={statusData}
              />
              <TextInput
                flex={{ sm: 1 }}
                w={{ base: '100%', sm: 'auto' }}
                placeholder={t('admin.moderation.search')}
                value={offers.query}
                onChange={(e) => offers.setQuery(e.currentTarget.value)}
                disabled={offerInitialLoading}
              />
            </Flex>

            {offers.loading ? (
              <Center p="xl"><Loader color="forest" /></Center>
            ) : offers.items.length === 0 ? (
              <Text c="dimmed" ta="center" p="xl">{t('admin.moderation.empty')}</Text>
            ) : (
              <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
                {offers.items.map((offer, i) => (
                  <ModerationOfferRow
                    key={offer.id}
                    offer={offer}
                    busy={offerActions.busyId === offer.id}
                    isLast={i === offers.items.length - 1}
                    onHide={() => setOfferPending({ action: 'hide', offer })}
                    onRestore={() => setOfferPending({ action: 'restore', offer })}
                    onRemove={() => setOfferPending({ action: 'remove', offer })}
                  />
                ))}
              </Paper>
            )}

            {offers.hasMore && (
              <Center>
                <Button variant="default" loading={offers.loadingMore} onClick={offers.loadMore}>
                  {t('admin.moderation.loadMore')}
                </Button>
              </Center>
            )}
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="events" pt="md">
          <Stack gap="md">
            <Flex direction={{ base: 'column', sm: 'row' }} align={{ sm: 'flex-end' }} gap="sm">
              <Select
                value={events.visibility}
                onChange={(v) => v && events.setVisibility(v as VisibilityFilter)}
                allowDeselect={false}
                disabled={eventInitialLoading}
                data={visibilityData}
              />
              <TextInput
                flex={{ sm: 1 }}
                w={{ base: '100%', sm: 'auto' }}
                placeholder={t('admin.moderation.search')}
                value={events.query}
                onChange={(e) => events.setQuery(e.currentTarget.value)}
                disabled={eventInitialLoading}
              />
            </Flex>

            {events.loading ? (
              <Center p="xl"><Loader color="forest" /></Center>
            ) : events.items.length === 0 ? (
              <Text c="dimmed" ta="center" p="xl">{t('admin.moderation.empty')}</Text>
            ) : (
              <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
                {events.items.map((event, i) => (
                  <ModerationEventRow
                    key={event.id}
                    event={event}
                    busy={eventActions.busyId === event.id}
                    isLast={i === events.items.length - 1}
                    onHide={() => setEventPending({ action: 'hide', event })}
                    onRestore={() => setEventPending({ action: 'restore', event })}
                    onRemove={() => setEventPending({ action: 'remove', event })}
                  />
                ))}
              </Paper>
            )}

            {events.hasMore && (
              <Center>
                <Button variant="default" loading={events.loadingMore} onClick={events.loadMore}>
                  {t('admin.moderation.loadMore')}
                </Button>
              </Center>
            )}
          </Stack>
        </Tabs.Panel>
      </Tabs>

      {/* Modal dla ofert */}
      <ModerationActionModal
        action={offerPending?.action ?? null}
        item={offerItem}
        submitting={offerSubmitting}
        onConfirm={handleOfferConfirm}
        onClose={() => { if (!offerSubmitting) setOfferPending(null); }}
      />

      {/* Modal dla wydarzeń */}
      <ModerationActionModal
        action={eventPending?.action ?? null}
        item={eventItem}
        submitting={eventSubmitting}
        onConfirm={handleEventConfirm}
        onClose={() => { if (!eventSubmitting) setEventPending(null); }}
      />
    </Stack>
  );
};
