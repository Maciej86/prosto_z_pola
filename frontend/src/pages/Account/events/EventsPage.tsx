import { useTranslation } from 'react-i18next';
import { TabPlaceholder } from '../TabPlaceholder';

/** Wydarzenia u rolnika (`/konto/wydarzenia`). Faza szkieletu: placeholder. */
export const EventsPage = () => {
  const { t } = useTranslation();
  return <TabPlaceholder title={t('account.events.title')} lead={t('account.events.lead')} />;
};
