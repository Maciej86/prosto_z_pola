// Budowa linku z landingu do katalogu (`/`). Te same nazwy parametrów co w
// `pages/Offers/catalogParams.ts` — katalog odczyta je bez żadnych zmian.

export type CatalogKm = 10 | 25 | 50 | 100;

export interface CatalogLinkInput {
  lat?: number;
  lng?: number;
  loc?: string;
  km?: CatalogKm;
  q?: string;
  /** Tylko samozbiór (`pickup=self`). */
  selfHarvest?: boolean;
}

/** Zwraca adres katalogu z filtrami, np. `/?lat=52.3&lng=16.1&loc=Nowy+Tomyśl&km=25`. */
export const buildCatalogHref = (input: CatalogLinkInput = {}): string => {
  const p = new URLSearchParams();
  if (input.q) p.set('q', input.q);
  if (input.selfHarvest) p.set('pickup', 'self');
  const hasPoint = Number.isFinite(input.lat) && Number.isFinite(input.lng);
  if (hasPoint) {
    p.set('lat', String(input.lat));
    p.set('lng', String(input.lng));
    if (input.loc) p.set('loc', input.loc);
    p.set('km', String(input.km ?? 25));
  }
  const s = p.toString();
  return s ? `/?${s}` : '/';
};
