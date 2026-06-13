/** Rola konta (spójna z ENUM `users.role` w bazie). */
export type UserRole = 'farmer' | 'customer' | 'admin';

/**
 * Bezpieczne dane użytkownika zwracane na zewnątrz (BEZ hasła). Jeden wspólny
 * kształt dla rejestracji, logowania i odświeżania sesji — żeby nie utrzymywać
 * kilku kopii tego samego typu (PublicUser/SessionUser/RotatedUser).
 */
export interface PublicUser {
  id: number;
  email: string;
  role: UserRole;
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
}
