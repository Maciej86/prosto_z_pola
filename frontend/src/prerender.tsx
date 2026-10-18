// Punkt wejścia PRERENDERU landingów (budowany przez Vite w trybie SSR przez
// `scripts/prerender.mjs`). Renderuje strony do statycznego HTML, żeby Google,
// Facebook i boty AI (które nie uruchamiają JS) widziały pełną treść i meta.
// W przeglądarce strony działają dalej normalnie (SPA, leniwe trasy).
import { renderToString } from 'react-dom/server';
import { MantineProvider } from '@mantine/core';
import { createStaticHandler, createStaticRouter, StaticRouterProvider, type RouteObject } from 'react-router-dom';
import i18n from './core/i18n';
import { theme } from './core/theme';
import { AuthProvider } from './core/auth/AuthContext';
import { Layout } from './components/Layout';
import { HomeLanding } from './pages/Landing/HomeLanding';
import { BuyersLanding } from './pages/Landing/BuyersLanding';
import { SellersLanding } from './pages/Landing/SellersLanding';
import { LegalPage } from './pages/Landing/LegalPage';
import { ContactPage } from './pages/Landing/ContactPage';
import { LANDING_PAGES, type LandingPath } from './pages/Landing/logic/meta';

const routes: RouteObject[] = [
  {
    Component: Layout,
    children: [
      { path: '/o-nas', Component: HomeLanding },
      { path: '/kupuj', Component: BuyersLanding },
      { path: '/sprzedawaj', Component: SellersLanding },
      { path: '/regulamin', Component: () => <LegalPage doc="terms" /> },
      { path: '/prywatnosc', Component: () => <LegalPage doc="privacy" /> },
      { path: '/kontakt', Component: ContactPage },
    ],
  },
];

/** Moduły źródłowe każdej strony — skrypt dobiera po nich pliki CSS/JS z manifestu Vite. */
export const SOURCE_MODULES: Record<LandingPath, string[]> = {
  '/o-nas': ['src/pages/Landing/HomeLanding.tsx'],
  '/kupuj': ['src/pages/Landing/BuyersLanding.tsx'],
  '/sprzedawaj': ['src/pages/Landing/SellersLanding.tsx'],
  '/regulamin': ['src/pages/Landing/LegalPage.tsx'],
  '/prywatnosc': ['src/pages/Landing/LegalPage.tsx'],
  '/kontakt': ['src/pages/Landing/ContactPage.tsx'],
};

export const PATHS = Object.keys(LANDING_PAGES) as LandingPath[];

/** HTML zawartości #root dla danej ścieżki. */
export const render = async (path: LandingPath): Promise<string> => {
  const handler = createStaticHandler(routes);
  const context = await handler.query(new Request(`http://localhost${path}`));
  if (context instanceof Response) throw new Error(`Prerender ${path}: nieoczekiwane przekierowanie`);
  const router = createStaticRouter(handler.dataRoutes, context);
  return renderToString(
    <MantineProvider theme={theme} defaultColorScheme="light">
      <AuthProvider>
        <StaticRouterProvider router={router} context={context} hydrate={false} />
      </AuthProvider>
    </MantineProvider>,
  );
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const FAQ_KEY: Partial<Record<LandingPath, 'home' | 'buyers' | 'sellers'>> = {
  '/o-nas': 'home',
  '/kupuj': 'buyers',
  '/sprzedawaj': 'sellers',
};

/** Znaczniki <head>: tytuł, opis, canonical, Open Graph, dane strukturalne. */
export const head = (path: LandingPath, siteUrl: string): string => {
  const { key, og } = LANDING_PAGES[path];
  const t = i18n.t.bind(i18n);
  const brand = t('brand.name');
  const title = t(`landing.meta.${key}.title`, { brand });
  const description = t(`landing.meta.${key}.description`);
  const url = `${siteUrl}${path}`;

  const jsonLd: object[] = [];
  if (path === '/o-nas') {
    jsonLd.push(
      { '@context': 'https://schema.org', '@type': 'Organization', name: brand, url: `${siteUrl}/o-nas`, email: t('landing.brand.contactEmail') },
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: brand,
        url: siteUrl,
        potentialAction: { '@type': 'SearchAction', target: `${siteUrl}/?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
      },
    );
  }
  const faqKey = FAQ_KEY[path];
  if (faqKey) {
    const faq = t(`landing.${faqKey}.faq.items`, { returnObjects: true }) as readonly { q: string; a: string }[];
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    });
  }

  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="pl_PL" />`,
    `<meta property="og:site_name" content="${esc(brand)}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(siteUrl + og)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    ...jsonLd.map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`),
  ].join('\n    ');
};

export const inSitemap = (path: LandingPath) => LANDING_PAGES[path].inSitemap;
