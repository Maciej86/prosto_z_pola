import { useCallback, useState } from 'react';
import { useAuth } from '../core/auth/auth';

/**
 * Bramka logowania. `requireAuth(action)`: gdy zalogowany — wykonuje akcję; gdy nie —
 * otwiera wspólny modal „Nie jesteś zalogowany". Widok modala renderuje `AuthRequiredModal`,
 * sterowany `opened`/`close`.
 */
export const useAuthGate = () => {
  const { status } = useAuth();
  const [opened, setOpened] = useState(false);

  const requireAuth = useCallback(
    (action: () => void) => {
      if (status === 'authenticated') action();
      else setOpened(true);
    },
    [status],
  );

  const close = useCallback(() => setOpened(false), []);
  return { opened, requireAuth, close };
};
