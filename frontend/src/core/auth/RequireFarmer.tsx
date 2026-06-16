import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useRole } from './useRole';

/**
 * Strażnik tras tylko dla ROLNIKA (zarządzanie ofertami). Inną rolę (klient) przerzucamy
 * na pulpit `/konto` — NIE na logowanie, bo użytkownik jest zalogowany. Zakłada owinięcie
 * w `ProtectedRoute` (sesja już gotowa, `user` istnieje, więc rola jest znana).
 * `replace`, żeby zablokowana trasa nie wpadła do historii (Wstecz nie wraca na nią).
 */
export const RequireFarmer = ({ children }: { children: ReactNode }) => {
  const { isFarmer } = useRole();
  if (!isFarmer) return <Navigate to="/konto" replace />;
  return <>{children}</>;
};
