import { useTranslation } from 'react-i18next';
import { TabPlaceholder } from '../TabPlaceholder';

/** Lokalizacja gospodarstwa na mapie (`/konto/lokalizacja`). Faza szkieletu: placeholder. */
export const LocationPage = () => {
  const { t } = useTranslation();
  return (
    <TabPlaceholder title={t('account.location.title')} lead={t('account.location.lead')} />
  );
};
