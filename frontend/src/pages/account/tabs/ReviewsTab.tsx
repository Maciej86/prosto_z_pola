import { useTranslation } from 'react-i18next';
import { TabPlaceholder } from './TabPlaceholder';

/** Opinie i reputacja (`/konto/opinie`). Faza szkieletu: placeholder. */
export const ReviewsTab = () => {
  const { t } = useTranslation();
  return <TabPlaceholder title={t('account.reviews.title')} lead={t('account.reviews.lead')} />;
};
