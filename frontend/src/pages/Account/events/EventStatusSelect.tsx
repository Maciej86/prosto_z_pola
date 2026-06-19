import { Select } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import type { EventStatusFilter } from '../../../api/events';

/**
 * Selekt filtra statusu nad listą „Biorę udział". Zmiana wartości re-inicjuje listę
 * (przez zależność `fetchPage` w `usePaginatedList`) i działa z „Pokaż więcej".
 */
export const EventStatusSelect = ({
  value,
  onChange,
}: {
  value: EventStatusFilter;
  onChange: (v: EventStatusFilter) => void;
}) => {
  const { t } = useTranslation();
  return (
    <Select
      size="sm"
      allowDeselect={false}
      value={value}
      onChange={(v) => onChange((v as EventStatusFilter) ?? 'all')}
      mb="md"
      maw={240}
      data={[
        { value: 'all', label: t('account.events.filter.all') },
        { value: 'ongoing', label: t('account.events.filter.ongoing') },
        { value: 'upcoming', label: t('account.events.filter.upcoming') },
        { value: 'ended', label: t('account.events.filter.ended') },
      ]}
    />
  );
};
