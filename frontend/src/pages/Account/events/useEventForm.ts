import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import { createEvent, updateEvent, getMyEvent } from '../../../api/events';
import type { EventInput } from '../../../api/events';

// Limity współdzielone z widokiem (maxLength + liczniki + twardy limit pozycji).
export const NAME_MIN = 2;
export const NAME_MAX = 120;
export const DESCRIPTION_MAX = 1000;
export const SCHEDULE_MAX = 10;

export type ScheduleMode = 'timed' | 'loose';

/** Pozycja harmonogramu. `time` ('HH:MM') używane tylko w trybie 'timed'. */
export interface ScheduleItem {
  time: string;
  text: string;
}

export interface EventFormValues {
  name: string;
  description: string; // HTML z edytora
  photos: string[]; // 0..1 elementu (uploader z max=1)
  date: string | null; // Mantine 9: DatePickerInput zwraca string 'YYYY-MM-DD'
  timeFrom: string; // 'HH:MM'
  timeTo: string; // 'HH:MM'
  scheduleMode: ScheduleMode;
  schedule: ScheduleItem[];
}

const emptyItem = (): ScheduleItem => ({ time: '', text: '' });

/** Czy HTML opisu ma realną treść (po usunięciu znaczników). Pusty edytor daje np. '<p></p>'. */
const hasHtmlText = (html: string | null): boolean =>
  html != null && html.replace(/<[^>]*>/g, '').trim().length > 0;

const INITIAL: EventFormValues = {
  name: '',
  description: '',
  photos: [],
  date: null,
  timeFrom: '',
  timeTo: '',
  scheduleMode: 'timed',
  schedule: [emptyItem()],
};

export interface UseEventFormOptions {
  onLoadOverride?: (id: number) => Promise<Awaited<ReturnType<typeof getMyEvent>>>;
  onSubmitOverride?: (id: number, input: EventInput) => Promise<{ id: number }>;
  redirectTo?: string;
}

/**
 * Logika formularza wydarzenia (widok: EventForm). Trzyma stan przez @mantine/form;
 * harmonogram to lista pozycji z twardym limitem SCHEDULE_MAX. `submit` wysyła do API
 * (POST /api/events) — odsiewanie pustych wierszy i czyszczenie godzin w trybie 'loose'
 * robi backend; błędy pól mapujemy z powrotem na formularz.
 */
export const useEventForm = (options?: UseEventFormOptions) => {
  const { tk } = useTk();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  // Walidacja pól obowiązkowych (nazwa, opis, zdjęcie, data, godzina od) — natychmiastowy
  // feedback; backend i tak waliduje ponownie (źródło prawdy). Komunikaty = te same klucze i18n.
  const form = useForm<EventFormValues>({
    mode: 'controlled',
    initialValues: INITIAL,
    validate: {
      name: (v) => (v.trim().length < NAME_MIN ? tk('api.validation.event.nameMin') : null),
      description: (v) => (hasHtmlText(v) ? null : tk('api.validation.event.descriptionRequired')),
      photos: (v) => (v.length < 1 ? tk('api.validation.event.photoRequired') : null),
      date: (v) => (!v ? tk('api.validation.event.dateRequired') : null),
      timeFrom: (v) => (!v ? tk('api.validation.event.timeFromRequired') : null),
    },
  });

  const params = useParams();
  const editId = params.id ? Number(params.id) : null;
  const isEdit = editId !== null;
  const [loadingEdit, setLoadingEdit] = useState(isEdit);

  // Tryb edycji: pobierz dane i wlej do formularza. setValues nadpisuje też schedule/photos.
  useEffect(() => {
    if (editId === null) return;
    let cancelled = false;
    void (async () => {
      try {
        const data = await (options?.onLoadOverride ?? getMyEvent)(editId);
        if (!cancelled) form.setValues(data);
      } catch (e) {
        if (!cancelled && e instanceof ApiError) {
          notifications.show({ color: 'red', message: tk(e.message) });
          navigate(options?.redirectTo ?? '/konto/wydarzenia');
        }
      } finally {
        if (!cancelled) setLoadingEdit(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  const canAddScheduleItem = form.values.schedule.length < SCHEDULE_MAX;

  const addScheduleItem = () => {
    if (form.values.schedule.length >= SCHEDULE_MAX) return;
    form.insertListItem('schedule', emptyItem());
  };

  const removeScheduleItem = (index: number) => form.removeListItem('schedule', index);

  // Przełączenie trybu nie kasuje opisów — w trybie 'loose' godziny po prostu nie są renderowane.
  const setScheduleMode = (mode: ScheduleMode) => form.setFieldValue('scheduleMode', mode);

  // Wysyłka do API. Puste wiersze harmonogramu i czyszczenie godzin w trybie 'loose'
  // robi backend (walidacja Zod) — tu wysyłamy surowy stan formularza. Błędy pól z
  // backendu mapujemy na pola formularza; sukces → notyfikacja + powrót na listę.
  const submit = async () => {
    // Walidacja kliencka pól obowiązkowych — przy błędach pokazujemy je przy polach i nie wysyłamy.
    if (form.validate().hasErrors) return;
    setSubmitting(true);
    try {
      const payload = {
        name: form.values.name, description: form.values.description, photos: form.values.photos,
        date: form.values.date, timeFrom: form.values.timeFrom, timeTo: form.values.timeTo,
        scheduleMode: form.values.scheduleMode, schedule: form.values.schedule,
      };
      if (isEdit && options?.onSubmitOverride) {
        await options.onSubmitOverride(editId!, payload);
      } else {
        const res = isEdit ? await updateEvent(editId!, payload) : await createEvent(payload);
        const msg = tk(res.message);
        if (msg) notifications.show({ color: 'green', message: msg });
      }
      navigate(options?.redirectTo ?? '/konto/wydarzenia');
    } catch (e) {
      if (e instanceof ApiError && e.fields) {
        e.fields.forEach((f) => form.setFieldError(f.path as keyof EventFormValues, tk(f.message)));
      } else if (e instanceof ApiError) {
        notifications.show({ color: 'red', message: tk(e.message) });
      } else {
        notifications.show({ color: 'red', message: tk('api.server.error') });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return {
    form,
    canAddScheduleItem,
    addScheduleItem,
    removeScheduleItem,
    setScheduleMode,
    submit,
    submitting,
    isEdit,
    loadingEdit,
    NAME_MAX,
    DESCRIPTION_MAX,
    SCHEDULE_MAX,
  };
};

// Typ formularza (do propsów ScheduleEditor) — nazwany inaczej niż komponent EventForm, by uniknąć kolizji.
export type EventFormApi = UseFormReturnType<EventFormValues>;
