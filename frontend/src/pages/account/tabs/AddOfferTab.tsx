import { useTranslation } from 'react-i18next';
import { TabPlaceholder } from './TabPlaceholder';

/** Formularz dodawania oferty (`/konto/oferty/nowa`). Faza szkieletu: placeholder. */
export const AddOfferTab = () => {
  const { t } = useTranslation();
  return <TabPlaceholder title={t('account.addOffer.title')} lead={t('account.addOffer.lead')} />;
};
