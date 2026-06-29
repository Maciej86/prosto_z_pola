import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Alert, Anchor, Center, Loader, SimpleGrid, Stack } from '@mantine/core';
import { usePublicEvent } from './usePublicEvent';
import { useEventOrganizer } from './useEventOrganizer';
import { parseEventId, buildEventPath } from './slug';
import { buildFarmerPath } from '../Farmer/slug';
import { useFarmerMessage } from '../Farmer/useFarmerMessage';
import { MessageModal } from '../Offers/MessageModal';
import { AuthRequiredModal } from '../../components/AuthRequiredModal/AuthRequiredModal';
import { SellerCard } from '../../components/SellerCard/SellerCard';
import { EventHeroPhoto, EventHeroMeta } from './detail/EventHero';
import { EventAttend } from './detail/EventAttend';
import { EventDescription } from './detail/EventDescription';
import { EventLocation } from './detail/EventLocation';
import { EventFarmerOffers } from './detail/EventFarmerOffers';
import { ReportButton } from '../../components/report/ReportButton';

/** Strona wydarzenia (/wydarzenia/:slugId) — prezentacja; logika w usePublicEvent. */
export const EventDetailPage = () => {
  const { t } = useTranslation();
  const { slugId } = useParams();
  const navigate = useNavigate();
  const id = parseEventId(slugId ?? '') ?? 0;
  const { event, loading, notFound } = usePublicEvent(id);
  // Hooków nie wolno wołać warunkowo — organizatora dopinamy z bezpiecznym fallbackiem 0;
  // boks rolnika renderuje się dopiero po wczytaniu wydarzenia i profilu organizatora.
  const { organizer } = useEventOrganizer(event?.organizerId ?? 0);
  const message = useFarmerMessage(event?.organizerId ?? 0);

  // Slug kanoniczny — wejście ze złym/pustym slugiem podmienia URL (bez reloadu).
  useEffect(() => {
    if (event && slugId) {
      const canonical = buildEventPath(event.id, event.title).split('/').pop();
      if (slugId !== canonical) navigate(`/wydarzenia/${canonical}`, { replace: true });
    }
  }, [event, slugId, navigate]);

  if (loading) {
    return <Center py="xl"><Loader color="forest" /></Center>;
  }

  if (notFound || !event) {
    return (
      <Stack align="center" gap="md" py="xl">
        <Alert color="honey" variant="light">{t('eventDetail.notFound')}</Alert>
        <Anchor component={Link} to="/wydarzenia">{t('eventDetail.back')}</Anchor>
      </Stack>
    );
  }

  return (
    <>
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl">
        <EventHeroPhoto event={event} />
        <Stack gap="md">
          <EventHeroMeta event={event} />
          <EventAttend
            eventId={event.id}
            initial={{
              attendeeCount: event.attendeeCount,
              attendeesPreview: event.attendeesPreview,
              youAttend: event.youAttend,
            }}
          />
          <ReportButton contentType="event" contentId={event.id} ownerId={event.organizerId} />
        </Stack>
      </SimpleGrid>

      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl" mt="xl">
        <EventDescription event={event} />
        <EventLocation event={event} />
      </SimpleGrid>

      <Stack mt={64}>
        <EventFarmerOffers organizerId={event.organizerId} />
      </Stack>

      {organizer && (
        <Stack mt="xl">
          <SellerCard
            seller={organizer}
            onViewProfile={() => navigate(buildFarmerPath(organizer.sellerId, organizer.farmName ?? organizer.displayName))}
            onMessage={message.open}
          />
        </Stack>
      )}

      <MessageModal
        opened={message.opened}
        recipientName={organizer?.farmName ?? organizer?.displayName ?? event.organizerName}
        body={message.body}
        setBody={message.setBody}
        submitting={message.submitting}
        canSubmit={message.canSubmit}
        onClose={message.close}
        onSubmit={() => void message.submit()}
      />

      <AuthRequiredModal opened={message.authGate.opened} onClose={message.authGate.close} />
    </>
  );
};
