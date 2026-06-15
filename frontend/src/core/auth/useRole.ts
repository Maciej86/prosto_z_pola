import { useAuth } from './auth';
import type { UserRole } from '../../types/models';

/**
 * Skrót do roli zalogowanego użytkownika. Cały panel `/konto/*` jest wspólny dla
 * rolnika i klienta — różnice (ukryte zakładki/pola, jedna vs dwie listy) bierzemy
 * z tych flag, zamiast budować osobne trasy.
 */
export const useRole = () => {
  const { user } = useAuth();
  const role: UserRole | null = user?.role ?? null;
  return {
    role,
    isFarmer: role === 'farmer',
    isCustomer: role === 'customer',
    isAdmin: role === 'admin',
  };
};
