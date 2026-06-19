import { useTranslation } from 'react-i18next';
import { ActionIcon, Button, Group, SegmentedControl, Stack, TextInput } from '@mantine/core';
import { TimePicker } from '@mantine/dates';
import { Plus, X } from 'lucide-react';
import type { EventFormApi, ScheduleMode } from './useEventForm';

/** Sekcja harmonogramu: przełącznik trybu (godzinowy/luźny) + lista pozycji (max w hooku). */
export const ScheduleEditor = ({
  form,
  canAdd,
  onAdd,
  onRemove,
  onModeChange,
}: {
  form: EventFormApi;
  canAdd: boolean;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onModeChange: (mode: ScheduleMode) => void;
}) => {
  const { t } = useTranslation();
  const timed = form.values.scheduleMode === 'timed';
  // Różne podpowiedzi dla kolejnych pól (cyklują, gdy pozycji jest więcej niż przykładów).
  const examples = t('account.events.form.schedule.examples', {
    returnObjects: true,
  }) as readonly string[];

  return (
    <Stack gap="sm">
      <SegmentedControl
        value={form.values.scheduleMode}
        onChange={(v) => onModeChange(v as ScheduleMode)}
        data={[
          { value: 'timed', label: t('account.events.form.schedule.modeTimed') },
          { value: 'loose', label: t('account.events.form.schedule.modeLoose') },
        ]}
      />

      <Stack gap="xs">
        {form.values.schedule.map((_, i) => (
          <Group key={i} gap="xs" wrap="nowrap" align="flex-start">
            {timed && (
              <TimePicker
                aria-label={t('account.events.form.schedule.timeAria')}
                withDropdown
                format="24h"
                w={130}
                {...form.getInputProps(`schedule.${i}.time`)}
              />
            )}
            <TextInput
              style={{ flex: 1 }}
              placeholder={examples[i % examples.length] ?? t('account.events.form.schedule.itemPlaceholder')}
              {...form.getInputProps(`schedule.${i}.text`)}
            />
            <ActionIcon
              variant="subtle"
              color="gray"
              mt={4}
              aria-label={t('account.events.form.schedule.remove')}
              onClick={() => onRemove(i)}
            >
              <X size={16} />
            </ActionIcon>
          </Group>
        ))}
      </Stack>

      <Button
        variant="light"
        color="forest"
        radius="xl"
        leftSection={<Plus size={16} />}
        disabled={!canAdd}
        onClick={onAdd}
        style={{ alignSelf: 'flex-start' }}
      >
        {t('account.events.form.schedule.add')}
      </Button>
    </Stack>
  );
};
