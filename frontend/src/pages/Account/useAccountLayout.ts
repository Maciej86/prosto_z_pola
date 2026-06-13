import { useDisclosure } from '@mantine/hooks';
import { useAuth } from '../../core/auth/auth';

/**
 * Logika ramki panelu (widok trzyma `AccountLayout`):
 *  - `opened`/`toggle`/`close` — stan wysuwanego menu na telefonie (hamburger),
 *  - `user` — zalogowany użytkownik (do nagłówka profilu),
 *  - `handleLogout` — wylogowanie.
 *
 * `close` wołamy po kliknięciu pozycji menu na telefonie, żeby szuflada sama się
 * chowała po przejściu do zakładki.
 */
export const useAccountLayout = () => {
  const [opened, { toggle, close }] = useDisclosure(false);
  const { user, logout } = useAuth();

  const handleLogout = () => void logout();

  return { opened, toggle, close, user, handleLogout };
};
