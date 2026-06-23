import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Współdzielony wrapper na `t()` z react-i18next. i18next typuje klucze względem słownika,
 * ale w hookach często przekazujemy klucze DYNAMICZNE (np. z błędów API) — `as never`
 * wyłącza to zawężanie w jednym miejscu zamiast powielać `const tk = (k) => t(k as never)`
 * w każdym hooku. Zwraca też surowe `t` dla wywołań ze stałym, znanym kluczem.
 *
 * `tk` jest STABILNE (useCallback) — żeby można je było bezpiecznie wstawiać do zależności
 * `useCallback`/`useEffect` bez wywoływania pętli przeładowań (inaczej nowa referencja co render).
 */
export const useTk = () => {
  const { t } = useTranslation();
  const tk = useCallback((key: string) => t(key as never), [t]);
  return { t, tk };
};
