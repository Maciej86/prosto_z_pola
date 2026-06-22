import { useEffect, useRef, useState, type ReactNode } from 'react';
import { loginRequest, refreshRequest, logoutRequest, type PublicUser } from '../../api/auth';
import { AuthContext, type AuthStatus } from './auth';
import { setAccessToken as storeToken, setOnSessionExpired } from '../../api/tokenStore';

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
  // Strażnik: /refresh przy starcie ma polecieć DOKŁADNIE raz. Bez tego React
  // StrictMode (dev) montuje efekt dwa razy → dwa /refresh z tym samym ciasteczkiem,
  // a rotacja unieważnia token między nimi i drugie żądanie wylogowuje usera.
  const bootstrapped = useRef(false);

  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;
    void (async () => {
      try {
        const res = await refreshRequest();
        if (res.data) {
          setUser(res.data.user);
          setAccessToken(res.data.accessToken);
          storeToken(res.data.accessToken);
          setStatus('authenticated');
          return;
        }
        setStatus('anonymous');
      } catch {
        // Brak/nieważna sesja (401) — po prostu niezalogowany.
        setStatus('anonymous');
      }
    })();
  }, []);

  const login = async (email: string, password: string): Promise<PublicUser> => {
    const res = await loginRequest({ email, password });
    setUser(res.data!.user);
    setAccessToken(res.data!.accessToken);
    storeToken(res.data!.accessToken);
    setStatus('authenticated');
    return res.data!.user;
  };

  const logout = async () => {
    try {
      await logoutRequest();
    } finally {
      setUser(null);
      setAccessToken(null);
      storeToken(null);
      setStatus('anonymous');
    }
  };

  /** Aktualizuje dane zalogowanego usera (np. po zapisaniu profilu). */
  const updateUser = (next: PublicUser) => setUser(next);

  /** Podmienia access token w stanie React i w tokenStore (np. po zmianie hasła). */
  const replaceAccessToken = (token: string) => {
    setAccessToken(token);
    storeToken(token);
  };

  /**
   * Czyści sesję w pamięci BEZ wołania /logout API.
   * Używane po usunięciu konta — backend już skasował cookie i konto nie istnieje.
   */
  const clearSession = () => {
    setUser(null);
    setAccessToken(null);
    storeToken(null);
    setStatus('anonymous');
  };

  // Gdy klient API nie zdoła odświeżyć sesji (refresh-on-401 padł) → wyloguj w UI.
  useEffect(() => {
    setOnSessionExpired(() => {
      setUser(null);
      setAccessToken(null);
      storeToken(null);
      setStatus('anonymous');
    });
    return () => setOnSessionExpired(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        status,
        user,
        accessToken,
        login,
        logout,
        setUser: updateUser,
        setAccessToken: replaceAccessToken,
        clearSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
