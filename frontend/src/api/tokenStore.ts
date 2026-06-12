/**
 * Magazyn access tokenu POZA Reactem — żeby klient `fetch` (api/client.ts) mógł
 * doklejać `Authorization` bez przeciągania tokenu przez propsy. `AuthContext`
 * synchronizuje tu token przy login/refresh/logout. Token żyje TYLKO w pamięci
 * (nie localStorage — ochrona przed XSS), więc znika po odświeżeniu strony
 * (sesję odtwarza wtedy bootstrap /refresh).
 */
let accessToken: string | null = null;
let onSessionExpired: (() => void) | null = null;

export const getAccessToken = (): string | null => accessToken;
export const setAccessToken = (token: string | null): void => {
  accessToken = token;
};

/** Rejestruje callback wołany, gdy refresh-on-401 ostatecznie zawiedzie. */
export const setOnSessionExpired = (cb: (() => void) | null): void => {
  onSessionExpired = cb;
};
export const notifySessionExpired = (): void => {
  onSessionExpired?.();
};
