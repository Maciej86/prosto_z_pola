// frontend/src/pages/Events/detail/EventAttend.tsx
import { useTranslation } from 'react-i18next';
import { Avatar } from '@mantine/core';
import { useEventAttend } from '../useEventAttend';
import { assetUrl, thumbUrlOf } from '../../../api/uploads';
import type { AttendanceSummary } from '../../../types/models';
import classes from './EventDetail.module.css';

// Dekoracyjne emoji dla uczestników anonimowych (jak makieta theme/wydarzenie.html).
const EMOJI = ['🧑‍🌾', '👩', '🧔', '👵', '🧒'];

/** Boks „Biorę udział": awatary (≤5) + licznik + toggle. */
export const EventAttend = ({ eventId, initial }: { eventId: number; initial: AttendanceSummary }) => {
  const { t } = useTranslation();
  const { count, preview, youAttend, submitting, toggle } = useEventAttend(eventId, initial);
  const more = count - preview.length;

  return (
    <div className={classes.attend}>
      <div className={classes.attendTop}>
        <div className={classes.avatars} aria-hidden="true">
          {preview.map((a, idx) =>
            a.displayName ? (
              <Avatar
                key={idx}
                size={38}
                radius="50%"
                src={a.avatarUrl ? assetUrl(thumbUrlOf(a.avatarUrl)) : null}
              >
                {a.displayName.charAt(0)}
              </Avatar>
            ) : (
              <span key={idx}>{EMOJI[idx % EMOJI.length]}</span>
            ),
          )}
          {more > 0 && <span className={classes.avatarsMore}>+{more}</span>}
        </div>
        <p className={classes.attendCount}>
          <strong>{count}</strong> {t('eventDetail.attend.count', { count })}
        </p>
      </div>
      <button type="button" className={classes.attendBtn} onClick={() => void toggle()} disabled={submitting}>
        {youAttend ? t('eventDetail.attend.ctaJoined') : t('eventDetail.attend.cta')}
      </button>
      <p className={classes.attendNote}>{t('eventDetail.attend.note')}</p>
    </div>
  );
};
