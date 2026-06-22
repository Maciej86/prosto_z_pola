/** Kody błędów akcji administracyjnych na użytkownikach (klucze i18n po stronie serwera). */
export type AdminGuardError =
  | 'api.admin.cannotActOnSelf'
  | 'api.admin.lastAdmin'
  | 'api.admin.promoteOnlyCustomer'
  | 'api.admin.cannotBlockAdmin'
  | 'api.admin.userNotFound';

/** Wynik funkcji domenowej akcji admina (koperta błędu). */
export type AdminActionResult = { error: AdminGuardError | null };

/** Nie wolno działać na samym sobie (blokada/usunięcie/degradacja). */
export const selfGuard = (actorId: number, targetId: number): AdminGuardError | null =>
  actorId === targetId ? 'api.admin.cannotActOnSelf' : null;

/** Awansować na admina można WYŁĄCZNIE konto klienta. */
export const promoteGuard = (targetRole: string): AdminGuardError | null =>
  targetRole === 'customer' ? null : 'api.admin.promoteOnlyCustomer';

/** Blokować można tylko nie-admina (admina najpierw się degraduje). */
export const blockGuard = (targetRole: string): AdminGuardError | null =>
  targetRole === 'admin' ? 'api.admin.cannotBlockAdmin' : null;

/** Nie wolno zdegradować/usunąć ostatniego admina (zawsze ≥1 admin w systemie). */
export const lastAdminGuard = (targetRole: string, adminCount: number): AdminGuardError | null =>
  targetRole === 'admin' && adminCount <= 1 ? 'api.admin.lastAdmin' : null;
