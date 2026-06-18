import { useForm, type UseFormReturnType } from '@mantine/form';

// Limity współdzielone z widokiem (maxLength + liczniki + twardy limit pozycji).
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

/**
 * Logika formularza wydarzenia (widok: EventForm). Trzyma stan przez @mantine/form;
 * harmonogram to lista pozycji z twardym limitem SCHEDULE_MAX. `submit` to na razie
 * zaślepka — wysyłkę do API dorobimy w osobnym etapie.
 */
export const useEventForm = () => {
  const form = useForm<EventFormValues>({ mode: 'controlled', initialValues: INITIAL });

  const canAddScheduleItem = form.values.schedule.length < SCHEDULE_MAX;

  const addScheduleItem = () => {
    if (form.values.schedule.length >= SCHEDULE_MAX) return;
    form.insertListItem('schedule', emptyItem());
  };

  const removeScheduleItem = (index: number) => form.removeListItem('schedule', index);

  // Przełączenie trybu nie kasuje opisów — w trybie 'loose' godziny po prostu nie są renderowane.
  const setScheduleMode = (mode: ScheduleMode) => form.setFieldValue('scheduleMode', mode);

  const submit = () => {
    // TODO (osobny etap): walidacja + wysyłka do API.
  };

  return {
    form,
    canAddScheduleItem,
    addScheduleItem,
    removeScheduleItem,
    setScheduleMode,
    submit,
    NAME_MAX,
    DESCRIPTION_MAX,
    SCHEDULE_MAX,
  };
};

// Typ formularza (do propsów ScheduleEditor) — nazwany inaczej niż komponent EventForm, by uniknąć kolizji.
export type EventFormApi = UseFormReturnType<EventFormValues>;
