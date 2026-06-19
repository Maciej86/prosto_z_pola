import { useTranslation } from 'react-i18next';
import { DescriptionSection } from '../../../components/DescriptionSection/DescriptionSection';
import { SectionLabel } from '../../../components/SectionCard/SectionCard';
import type { PublicEventDetail } from '../../../types/models';
import classes from './EventDetail.module.css';

/** Opis wydarzenia (HTML) + harmonogram. Sekcja znika, gdy nie ma czego pokazać. */
export const EventDescription = ({ event }: { event: PublicEventDetail }) => {
  const { t } = useTranslation();
  const items = event.schedule.filter((i) => i.text.trim().length > 0);

  return (
    <DescriptionSection
      label={t('eventDetail.sections.about')}
      html={event.description}
      extra={
        items.length > 0 ? (
          <>
            <SectionLabel>{t('eventDetail.sections.program')}</SectionLabel>
            <ul className={classes.program}>
              {items.map((i, idx) => (
                <li key={idx}>
                  {event.scheduleMode === 'timed' && i.time && (
                    <span className={classes.programTime}>{i.time}</span>
                  )}
                  <span>{i.text}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null
      }
    />
  );
};
