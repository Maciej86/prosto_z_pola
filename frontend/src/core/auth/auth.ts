import { createContext, useContext } from 'react';
import type { PublicUser } from '../../api/auth';

/**
 * Stan sesji:
 *  - 'loading'       — trwa bootstrap (próba /refresh po starcie aplikacji),
 *  - 'authenticated' — mamy zalogowanego użytkownika + access token w pamięci,
 *  - 'anonymous'     — brak ważnej sesji.
 */
export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface AuthState {
  status: AuthStatus;
  user: PublicUser | null;
  /** Access token (JWT) — TYLKO w pamięci JS, nigdy w localStorage (ochrona przed XSS). */
  accessToken: string | null;
  /** Loguje: woła /login i zapisuje sesję w stanie. Rzuca ApiError przy błędzie. */
  login: (email: string, password: string) => Promise<PublicUser>;
  /** Wylogowuje: woła /logout i czyści stan. */
  logout: () => Promise<void>;
  /** Aktualizuje dane zalogowanego usera (np. po zapisaniu profilu). */
  setUser: (user: PublicUser) => void;
  /** Podmienia access token (np. po zmianie hasła — backend wydaje nowy). */
  setAccessToken: (token: string) => void;
  /** Czyści sesję w pamięci BEZ wołania /logout (po usunięciu konta). */
  clearSession: () => void;
}

/** Kontekst sesji. Wartość dostarcza <AuthProvider>. */
export const AuthContext = createContext<AuthState | null>(null);

/** Hook dostępu do sesji. Rzuca, jeśli użyty poza <AuthProvider>. */
export const useAuth = (): AuthState => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth musi być użyty wewnątrz <AuthProvider>');
  return ctx;
};
