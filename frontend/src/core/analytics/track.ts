// Pomiar zdarzeń — własna analityka (first-party): zdarzenie trafia do naszego API
// (POST /api/analytics/events → tabela analytics_events), podgląd w panelu admina
// (/admin/analityka). Bez ciasteczek i bez localStorage: backend liczy anonimowy,
// jednodniowy skrót odwiedzającego (szczegóły: backend/db/schema.sql, analytics_events).
// Plan zdarzeń i konwencja UTM: docs/marketing/03-specyfikacja-landing-pages.md (7.4).
// Lista nazw MUSI być spójna z backendem (backend/src/config/schemas.ts → ANALYTICS_EVENTS).

import { API_URL } from '../../api/client';

export type TrackEvent =
  | 'lp_view'
  | 'lp_search'
  | 'lp_cta_click'
  | 'lp_season_select'
  | 'lp_segment_select'
  | 'lp_calculator_use'
  | 'lp_help_click'
  | 'register_complete'
  | 'reservation_created'
  | 'event_join';

export type TrackProps = Record<string, string | number | boolean | undefined>;

/** Nazwa zdarzenia DOM — dodatkowy punkt podpięcia (np. inne narzędzie w przyszłości). */
export const TRACK_DOM_EVENT = 'zm:track';

export interface TrackPayload {
  event: TrackEvent;
  path: string;
  props?: Record<string, string | number | boolean>;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrer?: string;
}

/** Składa ładunek: ścieżka bez query, UTM z adresu, parametry bez pustych wartości. */
export const buildTrackPayload = (
  event: TrackEvent,
  props: TrackProps,
  location: { pathname: string; search: string },
  referrer?: string,
): TrackPayload => {
  const sp = new URLSearchParams(location.search);
  const clean = Object.fromEntries(
    Object.entries(props).filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined),
  );
  return {
    event,
    path: location.pathname,
    props: Object.keys(clean).length > 0 ? clean : undefined,
    utmSource: sp.get('utm_source') || undefined,
    utmMedium: sp.get('utm_medium') || undefined,
    utmCampaign: sp.get('utm_campaign') || undefined,
    referrer: referrer || undefined,
  };
};

/** Prośba przeglądarki o brak śledzenia (Do Not Track / Global Privacy Control). */
const prefersNoTracking = (): boolean =>
  navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

// `document.referrer` w SPA nie zmienia się przy nawigacji, więc wysyłamy go tylko
// z pierwszym zdarzeniem po wejściu na stronę (tam ma sens: skąd przyszedł gość).
let referrerPending = true;

export const track = (event: TrackEvent, props: TrackProps = {}): void => {
  if (typeof window === 'undefined') return; // prerender (SSR) — nic nie mierzymy
  if (import.meta.env.DEV) console.debug('[track]', event, props);
  window.dispatchEvent(new CustomEvent(TRACK_DOM_EVENT, { detail: { event, props } }));
  if (import.meta.env.MODE === 'test' || prefersNoTracking()) return;

  const referrer = referrerPending ? document.referrer : undefined;
  referrerPending = false;
  const payload = buildTrackPayload(event, props, window.location, referrer);
  // keepalive: zdarzenie dojdzie nawet, gdy klik w CTA od razu przenosi na inną stronę.
  // Bez `credentials` — do API nie lecą żadne ciasteczka.
  void fetch(`${API_URL}/api/analytics/events`, {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {
    // Analityka nigdy nie psuje strony — błąd sieci ignorujemy.
  });
};
