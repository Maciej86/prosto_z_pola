import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { pl } from '../locale/locale';

/**
 * Konfiguracja i18n. Na razie TYLKO polski — brak przełącznika języków.
 *
 * Jeden wspólny słownik (`translation`); moduły rozdzielamy KLUCZEM GŁÓWNYM
 * na najwyższym poziomie (np. `login.…`, w przyszłości `offers.…`).
 */
void i18n.use(initReactI18next).init({
  lng: 'pl',
  fallbackLng: 'pl',
  resources: {
    pl: { translation: pl },
  },
  interpolation: {
    escapeValue: false, // React sam zabezpiecza przed XSS
  },
});

export default i18n;
