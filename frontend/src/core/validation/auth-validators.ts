// Wspólne reguły walidacji pól auth — jedno miejsce dla formularzy
// (rejestracja, logowanie, przypomnienie/reset hasła). Komunikaty (klucze i18n
// już przetłumaczone) przekazuje wołający, bo różnią się między modułami.

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Reguły siły hasła — MUSZĄ być spójne z backendem (config/schemas.ts).
export const PASSWORD_MIN = 8;
const HAS_DIGIT = /[0-9]/;
const HAS_SPECIAL = /[^A-Za-z0-9]/;

/** Walidator e-maila dla Mantine useForm. `message` = gotowy (przetłumaczony) tekst błędu. */
export const makeEmailRule =
  (message: string) =>
  (value: string): string | null =>
    EMAIL_RE.test(value) ? null : message;

/** Walidator siły hasła dla Mantine useForm. Zwraca pierwszy niespełniony warunek. */
export const makePasswordRule =
  (messages: { min: string; digit: string; special: string }) =>
  (value: string): string | null => {
    if (value.length < PASSWORD_MIN) return messages.min;
    if (!HAS_DIGIT.test(value)) return messages.digit;
    if (!HAS_SPECIAL.test(value)) return messages.special;
    return null;
  };
