import { env } from '../config/env.js';

export interface GeocodeResult {
  label: string;
  lat: number;
  lng: number;
}

interface NominatimRow {
  display_name: string;
  lat: string;
  lon: string;
}

/**
 * Geokoduje adres przez Nominatim (OSM). Ograniczone do PL, max 10 wyników. Wymagany przez
 * politykę Nominatim nagłówek User-Agent (identyfikacja aplikacji + sposób kontaktu = APP_URL).
 * Wołać tylko na jawne żądanie użytkownika (front: przycisk „Szukaj"). Rzuca na błąd/timeout.
 */
export const geocodeAddress = async (q: string): Promise<GeocodeResult[]> => {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.search = new URLSearchParams({
    format: 'jsonv2',
    countrycodes: 'pl',
    limit: '10',
    addressdetails: '1',
    q,
  }).toString();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': `ProstoZPola/1.0 (+${env.app.url})`, 'Accept-Language': 'pl' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Nominatim ${res.status}`);
    const rows = (await res.json()) as NominatimRow[];
    return rows.map((r) => ({ label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) }));
  } finally {
    clearTimeout(timeout);
  }
};
