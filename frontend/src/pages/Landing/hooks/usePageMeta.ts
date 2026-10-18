import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { LANDING_PAGES, SITE_URL, type LandingPath } from '../logic/meta';
import { track } from '../../../core/analytics/track';

const setMeta = (attr: 'name' | 'property', key: string, content: string) => {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
};

const setCanonical = (href: string) => {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    document.head.appendChild(el);
  }
  el.href = href;
};

/**
 * Ustawia tytuł, opis, canonical i Open Graph przy nawigacji w SPA. Pierwsze wejście
 * z wyszukiwarki/Facebooka dostaje te same wartości z prerenderowanego HTML.
 * Przy okazji wysyła `lp_view` (UTM z adresu dokłada track()).
 */
export const usePageMeta = (path: LandingPath) => {
  const { t } = useTranslation();
  const { key, og } = LANDING_PAGES[path];
  // Marka z `brand.name` — przyszły rebranding zmienia jeden klucz w całej aplikacji.
  const title = t(`landing.meta.${key}.title`, { brand: t('brand.name') });
  const description = t(`landing.meta.${key}.description`);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    setMeta('name', 'description', description);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:image', `${SITE_URL}${og}`);
    setMeta('property', 'og:url', `${SITE_URL}${path}`);
    setMeta('property', 'og:type', 'website');
    setMeta('property', 'og:locale', 'pl_PL');
    setMeta('name', 'twitter:card', 'summary_large_image');
    setCanonical(`${SITE_URL}${path}`);

    // Ścieżkę, UTM i odsyłacz dokłada sam track() — tu wystarczy nazwa zdarzenia.
    track('lp_view');

    return () => {
      document.title = previousTitle;
    };
  }, [path, title, description, og]);
};
