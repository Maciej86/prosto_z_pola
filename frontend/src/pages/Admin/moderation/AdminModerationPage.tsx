import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Center, Flex, Loader, Paper, Select, Stack, Tabs, Text, TextInput, Title } from '@mantine/core';
import { ModerationOfferRow } from './ModerationOfferRow';
import { ModerationActionModal } from './ModerationActionModal';
import { useModerationOffers } from './useModerationOffers';
import { useModerationActions } from './useModerationActions';
import type { ModerationOffer, OfferStatus } from '../../../types/models';

type StatusFilter = 'all' | OfferStatus;
type ActionKind = 'hide' | 'restore' | 'remove';

/** Zakładka Moderacja panelu admina — lista ofert z filtrem statusu i szukajką. */
export const AdminModerationPage = () => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<string | null>('offers');
  const [pending, setPending] = useState<{ action: ActionKind; offer: ModerationOffer } | null>(null);

  const offers = useModerationOffers();
  const actions = useModerationActions(offers.reload);

  // Modal trzymamy otwarty (a przycisk w stanie ładowania) aż do odpowiedzi z API.
  // busyId jest ustawiany synchronicznie na starcie akcji i zerowany po odpowiedzi.
  const submitting = pending !== null && actions.busyId === pending.offer.id;

  const initialLoading = offers.loading && offers.items.length === 0;

  const handleConfirm = async (reason: string) => {
    if (!pending) return;
    const { action, offer } = pending;
    if (action === 'hide') await actions.hide(offer.id, reason);
    else if (action === 'restore') await actions.restore(offer.id, reason);
    else await actions.remove(offer.id, reason);
    setPending(null);
  };

  const statusData: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: t('admin.moderation.status.all') },
    { value: 'draft', label: t('admin.moderation.status.draft') },
    { value: 'scheduled', label: t('admin.moderation.status.scheduled') },
    { value: 'active', label: t('admin.moderation.status.active') },
    { value: 'archived', label: t('admin.moderation.status.archived') },
    { value: 'finished', label: t('admin.moderation.status.finished') },
  ];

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
                disabled={initialLoading}
                data={statusData}
              />
              <TextInput
                flex={{ sm: 1 }}
                w={{ base: '100%', sm: 'auto' }}
                placeholder={t('admin.moderation.search')}
                value={offers.query}
                onChange={(e) => offers.setQuery(e.currentTarget.value)}
                disabled={initialLoading}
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
                    busy={actions.busyId === offer.id}
                    isLast={i === offers.items.length - 1}
                    onHide={() => setPending({ action: 'hide', offer })}
                    onRestore={() => setPending({ action: 'restore', offer })}
                    onRemove={() => setPending({ action: 'remove', offer })}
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
          <Text c="dimmed" ta="center" p="xl">{t('admin.soon')}</Text>
        </Tabs.Panel>
      </Tabs>

      <ModerationActionModal
        action={pending?.action ?? null}
        offer={pending?.offer ?? null}
        submitting={submitting}
        onConfirm={handleConfirm}
        onClose={() => { if (!submitting) setPending(null); }}
      />
    </Stack>
  );
};
