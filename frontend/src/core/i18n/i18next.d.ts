import 'i18next';
import type { AuthResources } from '../pages/Login/locale';

/**
 * Typowanie kluczy tłumaczeń — `t('login.title')` jest sprawdzane przez TS
 * i podpowiadane przez edytor. Każdy nowy namespace dopisujemy do `resources`.
 */
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'auth';
    resources: {
      auth: AuthResources;
    };
  }
}
