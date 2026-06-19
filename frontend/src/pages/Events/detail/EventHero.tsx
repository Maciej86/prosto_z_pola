import { useTranslation } from 'react-i18next';
import { Stack, Text } from '@mantine/core';
import { Calendar, Clock } from 'lucide-react';
import type { PublicEventDetail } from '../../../types/models';
import { assetUrl } from '../../../api/uploads';
import { OfferTitle } from '../../Offers/detail/OfferTitle';
import classes from './EventDetail.module.css';

// Rozbicie 'YYYY-MM-DD' lokalnie (bez toISOString — TZ-safe).
const dateParts = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return {
    month: new Intl.DateTimeFormat('pl-PL', { month: 'long' }).format(date),
    day: String(d),
    dow: new Intl.DateTimeFormat('pl-PL', { weekday: 'long' }).format(date),
    full: new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' }).format(date),
  };
};

const timeRange = (from: string | null, to: string | null): string | null =>
  from && to ? `${from}–${to}` : from ? from : null;

/** Lewa kolumna hero: zdjęcie wydarzenia z „kartką z kalendarza". */
export const EventHeroPhoto = ({ event }: { event: PublicEventDetail }) => {
  const d = dateParts(event.date);

  return (
    <div className={classes.heroPhoto}>
      {event.coverUrl ? (
        <img src={assetUrl(event.coverUrl)} alt={event.title} />
      ) : (
        <span className={classes.heroEmoji}>🎪</span>
      )}
      <div className={classes.datestamp}>
        <div className={classes.datestampBind}>
          <i />
          <i />
        </div>
        <span className={classes.datestampMonth}>{d.month}</span>
        <span className={classes.datestampDay}>{d.day}</span>
        <span className={classes.datestampDow}>{d.dow}</span>
      </div>
    </div>
  );
};

/** Prawa kolumna hero: tytuł + organizator + data/godziny. */
export const EventHeroMeta = ({ event }: { event: PublicEventDetail }) => {
  const { t } = useTranslation();
  const d = dateParts(event.date);
  const time = timeRange(event.timeFrom, event.timeTo);

  return (
    <div>
      <OfferTitle title={event.title} />
      <Text c="#6f8c5a" fw={600} mt={4}>
        {t('eventDetail.byFarm', { name: event.organizerName })}
      </Text>
      <Stack gap={10} mt="sm">
        <Text fz="md" fw={600} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Calendar size={17} color="var(--mantine-color-tomato-7)" /> {d.full}
        </Text>
        {time && (
          <Text fz="md" fw={600} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Clock size={17} color="var(--mantine-color-tomato-7)" /> {time}
          </Text>
        )}
      </Stack>
    </div>
  );
};
