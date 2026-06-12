import { z } from 'zod';

/**
 * Schemat rejestracji. ZOD sprawdza dane w runtime ORAZ daje typ (RegisterInput),
 * więc mamy jedno źródło prawdy dla walidacji i TypeScriptu.
 *
 * Uwaga: rejestracją można założyć tylko konto 'farmer' lub 'customer' —
 * roli 'admin' nie wystawiamy światu.
 */
export const registerSchema = z.object({
  email: z.email({ message: 'Podaj poprawny adres e‑mail' }).max(255),
  // bcrypt liczy tylko pierwsze 72 bajty — ograniczamy jawnie, żeby nie zwodzić.
  password: z
    .string()
    .min(8, 'Hasło musi mieć min. 8 znaków')
    .max(72, 'Hasło może mieć maksymalnie 72 znaki'),
  displayName: z.string().trim().min(2, 'Nazwa musi mieć min. 2 znaki').max(80),
  role: z.enum(['farmer', 'customer']),
  farmName: z.string().trim().max(160).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
