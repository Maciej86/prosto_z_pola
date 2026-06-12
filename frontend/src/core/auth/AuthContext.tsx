import { useEffect, useState, type ReactNode } from 'react';
import { loginRequest, refreshRequest, logoutRequest, type PublicUser } from '../../api/auth';
import { AuthContext, type AuthStatus } from './auth';

/**
 * Dostawca sesji. Po zamontowaniu próbuje odtworzyć sesję przez /refresh
 * (front nie ma access tokenu po odświeżeniu strony, ale przeglądarka ma
 * ciasteczko refresh). Sukces → 'authenticated', błąd → 'anonymous'.
 *
 * Kontekst, typy i hook useAuth są w `./auth` (osobny plik bez komponentu —
 * dzięki temu HMR/Fast Refresh działa poprawnie dla tego komponentu).
 */
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<PublicUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await refreshRequest();
        if (cancelled) return;
        if (res.data) {
          setUser(res.data.user);
          setAccessToken(res.data.accessToken);
          setStatus('authenticated');
          return;
        }
        setStatus('anonymous');
      } catch {
        // Brak/nieważna sesja (401) — po prostu niezalogowany.
        if (!cancelled) setStatus('anonymous');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (email: string, password: string) => {
    const res = await loginRequest({ email, password });
    if (res.data) {
      setUser(res.data.user);
      setAccessToken(res.data.accessToken);
      setStatus('authenticated');
    }
  };

  const logout = async () => {
    try {
      await logoutRequest();
    } finally {
      setUser(null);
      setAccessToken(null);
      setStatus('anonymous');
    }
  };

  return (
    <AuthContext.Provider value={{ status, user, accessToken, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
