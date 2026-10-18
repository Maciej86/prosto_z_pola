import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { track } from '../../../core/analytics/track';

/**
 * „Pomóż mi zacząć” bez backendu formularza: otwieramy program pocztowy z gotową
 * wiadomością (temat + miejscowość w treści). Adres w jednym kluczu i18n.
 */
export const useHelpMail = () => {
  const { t } = useTranslation();
  const [place, setPlace] = useState('');
  const email = t('landing.brand.contactEmail');

  const href = () => {
    const subject = encodeURIComponent(t('landing.sellers.helpCta.mailSubject'));
    const body = encodeURIComponent(t('landing.sellers.helpCta.mailBody', { place: place.trim() || '—' }));
    return `mailto:${email}?subject=${subject}&body=${body}`;
  };

  const send = () => {
    track('lp_help_click', { hasPlace: place.trim().length > 0 });
    window.location.href = href();
  };

  return { place, setPlace, send, email };
};
