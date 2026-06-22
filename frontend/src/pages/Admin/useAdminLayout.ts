import { useDisclosure } from '@mantine/hooks';
import { useAuth } from '../../core/auth/auth';

/**
 * Logika ramki panelu admina (widok trzyma `AdminLayout`):
 *  - `opened`/`toggle`/`close` — stan wysuwanego menu na telefonie,
 *  - `user` — zalogowany admin (do nagłówka),
 *  - `handleLogout` — wylogowanie (po nim ProtectedRoute zrzuca na logowanie).
 */
export const useAdminLayout = () => {
  const [opened, { toggle, close }] = useDisclosure(false);
  const { user, logout } = useAuth();

  const handleLogout = () => void logout();

  return { opened, toggle, close, user, handleLogout };
};
