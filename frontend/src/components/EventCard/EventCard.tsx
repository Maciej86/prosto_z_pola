import { Badge } from '@mantine/core';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { MyEvent } from '../../types/models';
import { OfferCard } from '../OfferCard/OfferCard';
import ocard from '../OfferCard/OfferCard.module.css';
import { formatDate } from '../../core/format/datetime';
import { buildEventPath } from '../../pages/Events/slug';
import {
  eventStatus,
  EVENT_STATUS_COLOR,
  eventStatusVariant,
} from '../../pages/Account/events/eventStatus';

/** Godziny pod datą: „10:00–14:00" / „10:00"; null gdy wydarzenie bez godziny (całodniowe). */
const fmtTime = (startsAt: string, endsAt: string | null): string | null => {
  const from = startsAt.slice(11, 16);
  const to = endsAt ? endsAt.slice(11, 16) : null;
  if (from === '00:00' && !to) return null;
  return to ? `${from}–${to}` : from;
};

/**
 * Wspólny kafel wydarzenia (strona gospodarstwa + katalog /wydarzenia) — wygląd 1:1 z kartą
 * oferty (OfferCard). Zamiast kategorii: badge statusu; zamiast ceny: data + godziny.
 * `showOrganizer` → podtytuł = nazwa organizatora (katalog, różni rolnicy); inaczej liczba
 * uczestników (strona pojedynczego gospodarstwa). Klik → strona wydarzenia.
 */
export const EventCard = ({
  event,
  showOrganizer = false,
}: {
  event: MyEvent;
  showOrganizer?: boolean;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const status = eventStatus(event.startsAt, event.endsAt);
  const to = buildEventPath(event.id, event.title);
  const time = fmtTime(event.startsAt, event.endsAt);

  return (
    <OfferCard
      to={to}
      favType="event"
      favId={event.id}
      onReserve={() => navigate(to)}
      actionLabel={t('account.events.list.viewEvent')}
      data={{
        title: event.title,
        categoryIcon: '🎪',
        categoryName: null,
        unitName: '',
        pickupCrate: false,
        priceCrate: null,
        pickupSelfHarvest: false,
        priceSelfHarvest: null,
        farmName: null,
        photos: event.coverUrl ? [event.coverUrl] : [],
        description: event.description,
      }}
      tag={
        <Badge color={EVENT_STATUS_COLOR[status]} variant={eventStatusVariant(status)}>
          {t(`account.events.status.${status}`)}
        </Badge>
      }
      subtitle={
        showOrganizer
          ? event.organizerName
          : t('account.events.attendeeCount', { count: event.attendeeCount })
      }
      meta={
        <div className={ocard.ocardPriceItem}>
          <strong className={ocard.ocardPriceVal}>{formatDate(event.startsAt)}</strong>
          {time && <span className={ocard.ocardPick}>{time}</span>}
        </div>
      }
    />
  );
};
