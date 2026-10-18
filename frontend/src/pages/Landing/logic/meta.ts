// Meta (tytuł, opis, Open Graph) stron landingowych — jedno źródło dla hooka
// `usePageMeta` (nawigacja w SPA) i dla skryptu prerenderu (statyczny HTML).

export type LandingPath = '/o-nas' | '/kupuj' | '/sprzedawaj' | '/regulamin' | '/prywatnosc' | '/kontakt';

export type LandingMetaKey = 'home' | 'buyers' | 'sellers' | 'terms' | 'privacy' | 'contact';

export interface LandingPageMeta {
  key: LandingMetaKey;
  /** Obrazek Open Graph 1200×630 (public/landing/og/). */
  og: string;
  /** Czy strona trafia do sitemap.xml. */
  inSitemap: boolean;
}

export const LANDING_PAGES: Record<LandingPath, LandingPageMeta> = {
  '/o-nas': { key: 'home', og: '/landing/og/o-nas.jpg', inSitemap: true },
  '/kupuj': { key: 'buyers', og: '/landing/og/kupuj.jpg', inSitemap: true },
  '/sprzedawaj': { key: 'sellers', og: '/landing/og/sprzedawaj.jpg', inSitemap: true },
  '/regulamin': { key: 'terms', og: '/landing/og/o-nas.jpg', inSitemap: false },
  '/prywatnosc': { key: 'privacy', og: '/landing/og/o-nas.jpg', inSitemap: false },
  '/kontakt': { key: 'contact', og: '/landing/og/o-nas.jpg', inSitemap: true },
};

/** Adres produkcyjny (canonical, og:url, sitemap). Nadpisywalny przez VITE_SITE_URL. */
export const SITE_URL: string = (import.meta.env?.VITE_SITE_URL as string | undefined) ?? 'https://zielonamiedza.pl';
