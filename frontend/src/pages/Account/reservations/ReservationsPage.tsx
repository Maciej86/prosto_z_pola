import { useTranslation } from 'react-i18next';
import { TabPlaceholder } from '../TabPlaceholder';

/** Rezerwacje od klientów (`/konto/rezerwacje`). Faza szkieletu: placeholder. */
export const ReservationsPage = () => {
  const { t } = useTranslation();
  return (
    <TabPlaceholder
      title={t('account.reservations.title')}
      lead={t('account.reservations.lead')}
    />
  );
};
