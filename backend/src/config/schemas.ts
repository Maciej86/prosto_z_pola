import { z } from 'zod';

// Reguła siły hasła — MUSI być spójna z frontem (frontend/src/pages/Login/useRegisterForm.ts).
export const PASSWORD_MIN = 8;
export const PASSWORD_HAS_DIGIT = /[0-9]/;
export const PASSWORD_HAS_SPECIAL = /[^A-Za-z0-9]/;

/**
 * Schemat rejestracji. `message` w każdej regule to KLUCZ TŁUMACZENIA — front go tłumaczy.
 * Rejestracją można założyć tylko konto 'farmer' lub 'customer' (nie 'admin').
 */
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

/**
 * Schemat logowania. Hasła NIE walidujemy regułami siły (to weryfikuje rejestracja) —
 * tu wystarczy, że jest niepuste. `message` to KLUCZ i18n.
 */
export const loginSchema = z.object({
  email: z.email({ message: 'api.validation.email.invalid' }).max(255, 'api.validation.email.max'),
  password: z.string().min(1, 'api.validation.password.required'),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Body trasy POST /api/auth/verify. `message` to KLUCZ i18n. */
export const verifyEmailSchema = z.object({
  token: z.string().min(1, 'api.validation.token.required').max(64, 'api.validation.token.max'),
});
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

/** Body trasy POST /api/auth/resend-verification. */
export const resendVerificationSchema = z.object({
  email: z.email({ message: 'api.validation.email.invalid' }).max(255, 'api.validation.email.max'),
});
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;

/** Body trasy POST /api/auth/forgot-password. */
export const forgotPasswordSchema = z.object({
  email: z.email({ message: 'api.validation.email.invalid' }).max(255, 'api.validation.email.max'),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

/**
 * Body trasy POST /api/auth/reset-password. Token z linku + nowe hasło
 * (te same reguły siły co przy rejestracji). `message` to KLUCZ i18n.
 */
export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'api.validation.token.required').max(64, 'api.validation.token.max'),
  password: z
    .string()
    .min(PASSWORD_MIN, 'api.validation.password.min')
    .max(72, 'api.validation.password.max')
    .regex(PASSWORD_HAS_DIGIT, 'api.validation.password.digit')
    .regex(PASSWORD_HAS_SPECIAL, 'api.validation.password.special'),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
