import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useRole } from './useRole';

/**
 * Admin = konto systemowe i nie korzysta z panelu `/konto`. Owija panel użytkownika
 * i przerzuca admina do `/admin`, żeby istniał dokładnie jeden „dom" dla każdej roli.
 */
export const RedirectAdminHome = ({ children }: { children: ReactNode }) => {
  const { isAdmin } = useRole();
  if (isAdmin) return <Navigate to="/admin" replace />;
  return <>{children}</>;
};
