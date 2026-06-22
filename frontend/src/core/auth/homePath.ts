import type { UserRole } from '../../types/models';

/**
 * Dokąd „należy" dana rola — wspólne źródło prawdy dla przekierowań.
 * Admin = konto systemowe → panel `/admin`. Pozostali (i brak roli) → panel `/konto`.
 */
export const homePathForRole = (role: UserRole | null): string =>
  role === 'admin' ? '/admin' : '/konto';
