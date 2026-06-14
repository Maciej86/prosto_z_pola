import { apiGet, apiSend } from './client';

export interface LocationData {
  lat: number | null;
  lng: number | null;
  address: string | null;
  directions: string | null;
}
export interface GeocodeResult {
  label: string;
  lat: number;
  lng: number;
}

export const getLocation = () => apiGet<LocationData>('/api/location');

export const updateLocation = (input: LocationData) =>
  apiSend<LocationData>('PATCH', '/api/location', input);

export const geocode = (q: string) =>
  apiGet<GeocodeResult[]>(`/api/location/geocode?q=${encodeURIComponent(q)}`);
