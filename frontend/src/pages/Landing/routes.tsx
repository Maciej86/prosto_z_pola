import type { RouteObject } from 'react-router-dom';

/**
 * Trasy landingów — dzieci wspólnej ramki `Layout` (ten sam nagłówek z menu „O nas ▾”
 * i stopka co katalog i strona oferty). Ładowane leniwie (osobne, małe paczki JS).
 * Ten sam zestaw ścieżek prerenderuje `scripts/prerender.mjs` (patrz `src/prerender.tsx`).
 */
export const landingRoutes: RouteObject[] = [
  { path: '/o-nas', lazy: async () => ({ Component: (await import('./HomeLanding')).HomeLanding }) },
  { path: '/kupuj', lazy: async () => ({ Component: (await import('./BuyersLanding')).BuyersLanding }) },
  { path: '/sprzedawaj', lazy: async () => ({ Component: (await import('./SellersLanding')).SellersLanding }) },
  {
    path: '/regulamin',
    lazy: async () => {
      const { LegalPage } = await import('./LegalPage');
      return { Component: () => <LegalPage doc="terms" /> };
    },
  },
  {
    path: '/prywatnosc',
    lazy: async () => {
      const { LegalPage } = await import('./LegalPage');
      return { Component: () => <LegalPage doc="privacy" /> };
    },
  },
  { path: '/kontakt', lazy: async () => ({ Component: (await import('./ContactPage')).ContactPage }) },
];
