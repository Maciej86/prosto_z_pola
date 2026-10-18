// frontend/src/pages/Events/useEventAttend.ts
import { useRef, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { joinEvent, leaveEvent } from '../../api/events';
import { track } from '../../core/analytics/track';
import { getAnonToken } from '../../core/anonToken';
import { ApiError } from '../../api/client';
import type { AttendanceSummary, AttendeePreview } from '../../types/models';

/** Logika boksu „Biorę udział": toggle dołącz/zrezygnuj + świeże podsumowanie z serwera. */
export const useEventAttend = (eventId: number, initial: AttendanceSummary) => {
  const { t } = useTranslation();
  const [count, setCount] = useState(initial.attendeeCount);
  const [preview, setPreview] = useState<AttendeePreview[]>(initial.attendeesPreview);
  const [youAttend, setYouAttend] = useState(initial.youAttend);
  const [submitting, setSubmitting] = useState(false);
  // Strażnik przed podwójnym kliknięciem w wąskim oknie przed re-renderem (disabled łapie dopiero
  // po renderze) — ref zmienia się synchronicznie, więc drugi klik w tym samym tiku jest ignorowany.
  const inFlight = useRef(false);

  const apply = (s: AttendanceSummary) => {
    setCount(s.attendeeCount);
    setPreview(s.attendeesPreview);
    setYouAttend(s.youAttend);
  };

  const toggle = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    try {
      const token = getAnonToken();
      const env = youAttend ? await leaveEvent(eventId, token) : await joinEvent(eventId, token);
      // Sukces zawsze niesie świeże podsumowanie; brak data = nieoczekiwany kształt → komunikat.
      if (env.data && !youAttend) track('event_join');
      if (env.data) apply(env.data);
      else notifications.show({ color: 'red', message: t('api.server.error') });
    } catch (e) {
      notifications.show({
        color: 'red',
        message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
      });
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  return { count, preview, youAttend, submitting, toggle };
};
