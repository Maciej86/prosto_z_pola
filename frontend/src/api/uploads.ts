import { apiUpload, ApiError } from './client';

// Bez trailing slash — inaczej assetUrl produkowałby `//upload/…`, gdy VITE_API_URL kończy się `/`.
const API_BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

/** Pełny URL do zasobu serwowanego przez backend (zdjęcia są pod innym originem niż front w dev). */
export const assetUrl = (relativePath: string): string => `${API_BASE}${relativePath}`;

/** URL miniatury z URL-a pełnego (ta sama konwencja co backend). */
export const thumbUrlOf = (url: string): string => url.replace(/\.webp$/, '_thumb.webp');

/** Wgrywa zdjęcie profilowe (multipart, pole `avatar`). Zwraca względny URL. */
export const uploadAvatar = async (file: File): Promise<string> => {
  const body = new FormData();
  body.append('avatar', file);
  const res = await apiUpload<{ url: string }>('/api/uploads/avatar', body);
  if (!res.data?.url) throw new ApiError(502, 'api.upload.failed');
  return res.data.url;
};

/** Wgrywa jedno zdjęcie oferty (multipart). Zwraca względny URL pełnego zdjęcia. */
export const uploadOfferPhoto = async (file: File): Promise<string> => {
  const body = new FormData();
  body.append('photo', file);
  const res = await apiUpload<{ url: string }>('/api/uploads/offer-photo', body);
  // Sukces (2xx) bez `url` = nieoczekiwany kształt odpowiedzi → traktujemy jak błąd uploadu,
  // żeby wywołujący dostał ApiError z czytelnym kluczem zamiast TypeError na res.data.url.
  if (!res.data?.url) throw new ApiError(502, 'api.upload.failed');
  return res.data.url;
};
