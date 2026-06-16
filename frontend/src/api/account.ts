import { apiGet, apiSend, type ApiEnvelope } from './client';
import type { PublicUser } from './auth';

export interface AccountData {
  email: string;
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  bio: string | null;
}

export const getAccount = () => apiGet<AccountData>('/api/account');

export const updateProfile = (input: {
  displayName: string;
  farmName: string | null;
  bio: string | null;
  avatarUrl: string | null;
}): Promise<ApiEnvelope<PublicUser>> => apiSend<PublicUser>('PATCH', '/api/account/profile', input);

export const changePassword = (
  currentPassword: string,
  newPassword: string,
): Promise<ApiEnvelope<{ accessToken: string }>> =>
  apiSend<{ accessToken: string }>('PATCH', '/api/account/password', { currentPassword, newPassword });

export const deleteAccount = (currentPassword: string): Promise<ApiEnvelope<null>> =>
  apiSend<null>('DELETE', '/api/account', { currentPassword });

/** Skróty liczbowe panelu rolnika (GET /api/account/overview). */
export interface FarmerOverview {
  activeOffers: number;
  pendingReservations: number;
  reviewsUp: number;
  reviewsDown: number;
}

export const getFarmerOverview = () => apiGet<FarmerOverview>('/api/account/overview');
