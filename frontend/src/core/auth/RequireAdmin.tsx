import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useRole } from './useRole';

/**
 * Strażnik tras tylko dla ADMINA. Nie-admina (zalogowanego) przerzucamy na `/konto`
 * — NIE na logowanie (jest zalogowany). Zakłada owinięcie w `ProtectedRoute`
 * (sesja gotowa, rola znana). `replace`, by zablokowana trasa nie wpadła do historii.
 */
export const RequireAdmin = ({ children }: { children: ReactNode }) => {
  const { isAdmin } = useRole();
  if (!isAdmin) return <Navigate to="/konto" replace />;
  return <>{children}</>;
};
