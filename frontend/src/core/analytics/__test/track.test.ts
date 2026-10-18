import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildTrackPayload, track, TRACK_DOM_EVENT } from '../track';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('buildTrackPayload', () => {
  it('bierze ścieżkę bez query, UTM z adresu i pomija puste parametry', () => {
    const p = buildTrackPayload(
      'lp_cta_click',
      { section: 'hero', segment: undefined, gps: false },
      { pathname: '/sprzedawaj', search: '?dla=ogrodek&utm_source=ulotka&utm_medium=qr&utm_campaign=kgw-2027' },
      'https://m.facebook.com/',
    );
    expect(p).toEqual({
      event: 'lp_cta_click',
      path: '/sprzedawaj',
      props: { section: 'hero', gps: false },
      utmSource: 'ulotka',
      utmMedium: 'qr',
      utmCampaign: 'kgw-2027',
      referrer: 'https://m.facebook.com/',
    });
  });

  it('bez UTM, parametrów i odsyłacza — same pola wymagane', () => {
    const p = buildTrackPayload('lp_view', {}, { pathname: '/kupuj', search: '' }, '');
    expect(p).toEqual({
      event: 'lp_view',
      path: '/kupuj',
      props: undefined,
      utmSource: undefined,
      utmMedium: undefined,
      utmCampaign: undefined,
      referrer: undefined,
    });
  });
});

describe('track', () => {
  it('w testach nie wysyła żądań, ale emituje zdarzenie DOM', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const listener = vi.fn();
    window.addEventListener(TRACK_DOM_EVENT, listener);
    track('event_join');
    window.removeEventListener(TRACK_DOM_EVENT, listener);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
