import 'i18next';
import type { PlResources } from '../locale/locale';

/**
 * Typowanie kluczy tłumaczeń — `t('login.signIn.title')` jest sprawdzane przez
 * TS i podpowiadane w edytorze. Jeden namespace `translation`; moduły rozdziela
 * klucz główny w słowniku.
 */
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: {
      translation: PlResources;
    };
  }
}
