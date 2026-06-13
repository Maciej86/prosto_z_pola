import { useTranslation } from 'react-i18next';
import { TabPlaceholder } from '../TabPlaceholder';

/** Ustawienia konta — dane jak przy rejestracji (`/konto/ustawienia`). Faza szkieletu: placeholder. */
export const SettingsPage = () => {
  const { t } = useTranslation();
  return (
    <TabPlaceholder title={t('account.settings.title')} lead={t('account.settings.lead')} />
  );
};
