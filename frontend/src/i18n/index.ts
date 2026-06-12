import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { authPl } from '../pages/Login/locale';

/**
 * Konfiguracja i18n. Na razie TYLKO polski — brak przełącznika języków.
 *
 * Każdy moduł trzyma własne tłumaczenia jako osobny namespace. Dodając nowy
 * moduł: utwórz w nim `locale.ts` i zarejestruj jego namespace tutaj w `resources`
 * oraz na liście `ns`.
 */
export const defaultNS = 'auth';

void i18n.use(initReactI18next).init({
  lng: 'pl',
  fallbackLng: 'pl',
  ns: ['auth'],
  defaultNS,
  resources: {
    pl: {
      auth: authPl,
    },
  },
  interpolation: {
    escapeValue: false, // React sam zabezpiecza przed XSS
  },
});

export default i18n;
