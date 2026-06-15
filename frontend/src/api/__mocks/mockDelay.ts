/**
 * Symuluje opóźnienie sieci dla warstwy mocków — żeby UI realnie pokazywał stany
 * ładowania (loadery, skeletony), zanim podłączymy prawdziwe API. Zwraca `value`
 * po `ms` milisekundach.
 */
export const mockDelay = <T>(value: T, ms = 400): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms));
