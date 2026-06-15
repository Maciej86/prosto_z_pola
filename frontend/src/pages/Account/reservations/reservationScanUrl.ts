/** Buduje adres, który koduje QR rezerwacji — publiczna strona `/r/:token` rozwiązuje token. */
export const reservationScanUrl = (token: string): string =>
  `${window.location.origin}/r/${token}`;
