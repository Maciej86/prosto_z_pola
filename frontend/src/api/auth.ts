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
}

/** POST /api/auth/register — zakłada konto. Błędy lecą jako ApiError. */
export const registerRequest = (payload: RegisterPayload) =>
  apiPost<{ user: PublicUser }>('/api/auth/register', payload);
