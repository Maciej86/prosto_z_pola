import { z } from 'zod';

/**
 * Schemat rejestracji. ZOD sprawdza dane w runtime ORAZ daje typ (RegisterInput),
 * więc mamy jedno źródło prawdy dla walidacji i TypeScriptu.
 *
 * Uwaga: rejestracją można założyć tylko konto 'farmer' lub 'customer' —
 * roli 'admin' nie wystawiamy światu.
 */
// Reguła siły hasła — MUSI być spójna z frontem (frontend/src/pages/Login/useRegisterForm.ts).
export const PASSWORD_MIN = 8;
export const PASSWORD_HAS_DIGIT = /[0-9]/;
export const PASSWORD_HAS_SPECIAL = /[^A-Za-z0-9]/;

// `message` w każdej regule to KLUCZ TŁUMACZENIA — front go tłumaczy.
export const registerSchema = z.object({
  email: z.email({ message: 'api.validation.email.invalid' }).max(255, 'api.validation.email.max'),
  // bcrypt liczy tylko pierwsze 72 bajty — ograniczamy jawnie, żeby nie zwodzić.
  password: z
    .string()
    .min(PASSWORD_MIN, 'api.validation.password.min')
    .max(72, 'api.validation.password.max')
    .regex(PASSWORD_HAS_DIGIT, 'api.validation.password.digit')
    .regex(PASSWORD_HAS_SPECIAL, 'api.validation.password.special'),
  displayName: z
    .string()
    .trim()
    .min(2, 'api.validation.displayName.min')
    .max(80, 'api.validation.displayName.max'),
  role: z.enum(['farmer', 'customer'], { message: 'api.validation.role.invalid' }),
  farmName: z.string().trim().max(160, 'api.validation.farmName.max').optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
