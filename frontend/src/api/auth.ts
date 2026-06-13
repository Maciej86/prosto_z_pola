import { apiPost } from './client';
import type { UserRole } from '../types/models';

export interface RegisterPayload {
  email: string;
  password: string;
  displayName: string;
  role: 'farmer' | 'customer';
  farmName?: string;
}

/** Publiczne dane użytkownika zwracane przez backend (bez hasła). */
export interface PublicUser {
  id: number;
  email: string;
  role: UserRole;
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
}

/** Dane sesji zwracane przez /login i /refresh: user + access token (do pamięci frontu). */
export interface SessionData {
  user: PublicUser;
  accessToken: string;
}

/** POST /api/auth/register — zakłada konto. Błędy lecą jako ApiError. */
export const registerRequest = (payload: RegisterPayload) =>
  apiPost<{ user: PublicUser }>('/api/auth/register', payload);

/** POST /api/auth/login — logowanie. Sukces → { user, accessToken }; błędy jako ApiError. */
export const loginRequest = (payload: { email: string; password: string }) =>
  apiPost<SessionData>('/api/auth/login', payload);

/**
 * POST /api/auth/refresh — wymiana ciasteczka refresh na nowy access token.
 * Używane też do bootstrapu sesji po odświeżeniu strony. 401 (brak/nieważna
 * sesja) leci jako ApiError — caller traktuje to jako „niezalogowany".
 */
export const refreshRequest = () => apiPost<SessionData>('/api/auth/refresh', {});

/** POST /api/auth/logout — unieważnia sesję (ciasteczko + token w bazie). */
export const logoutRequest = () => apiPost<null>('/api/auth/logout', {});

/** POST /api/auth/verify — potwierdza adres e-mail surowym tokenem z linku. */
export const verifyEmailRequest = (token: string) =>
  apiPost<null>('/api/auth/verify', { token });

/** POST /api/auth/resend-verification — ponawia wysyłkę linku (odpowiedź zawsze identyczna). */
export const resendVerificationRequest = (email: string) =>
  apiPost<null>('/api/auth/resend-verification', { email });

/** POST /api/auth/forgot-password — prośba o link do zmiany hasła (odpowiedź zawsze identyczna). */
export const forgotPasswordRequest = (email: string) =>
  apiPost<null>('/api/auth/forgot-password', { email });

/** POST /api/auth/reset-password — ustawia nowe hasło na podstawie tokenu z linku. */
export const resetPasswordRequest = (token: string, password: string) =>
  apiPost<null>('/api/auth/reset-password', { token, password });
