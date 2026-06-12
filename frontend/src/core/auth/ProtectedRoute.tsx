import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { Center, Loader } from '@mantine/core';
import { useAuth } from './auth';

/**
 * Strażnik trasy chronionej. Trzy stany sesji:
 *  - 'loading'   — trwa bootstrap (/refresh po starcie) → pokazujemy loader,
 *  - 'anonymous' — brak sesji → redirect na logowanie,
 *  - 'authenticated' — renderujemy zawartość.
 *
 * `replace` w Navigate, żeby logowanie nie wpadło do historii (Wstecz nie wraca
 * na chronioną trasę, z której nas wyrzucono).
 */
export const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const { status } = useAuth();

  if (status === 'loading') {
    return (
      <Center mih="100vh">
        <Loader color="tomato.6" />
      </Center>
    );
  }
  if (status === 'anonymous') {
    return <Navigate to="/logowanie" replace />;
  }
  return <>{children}</>;
};
