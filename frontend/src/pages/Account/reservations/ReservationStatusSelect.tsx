import { Select } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import type { ReservationStatusFilter } from '../../../api/reservations';

/**
 * Selekt filtra statusu nad listą rezerwacji. Zmiana wartości re-inicjuje listę
 * (przez zależność `fetchPage` w `usePaginatedList`) i działa z „Pokaż więcej".
 */
export const ReservationStatusSelect = ({
  value,
  onChange,
}: {
  value: ReservationStatusFilter;
  onChange: (v: ReservationStatusFilter) => void;
}) => {
  const { t } = useTranslation();
  return (
    <Select
      size="sm"
      allowDeselect={false}
      value={value}
      onChange={(v) => onChange((v as ReservationStatusFilter) ?? 'all')}
      mb="md"
      maw={240}
      data={[
        { value: 'all', label: t('account.reservations.filter.all') },
        { value: 'pending', label: t('account.reservations.filter.pending') },
        { value: 'confirmed', label: t('account.reservations.filter.confirmed') },
        { value: 'fulfilled', label: t('account.reservations.filter.fulfilled') },
        { value: 'rejected', label: t('account.reservations.filter.rejected') },
      ]}
    />
  );
};
