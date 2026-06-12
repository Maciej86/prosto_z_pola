import type { BuiltEmail } from './verify-email.js';

export interface ResetPasswordEmailParams {
  displayName: string;
  resetUrl: string;
}

/** Escapuje znaki HTML — displayName trafia do treści maila jako tekst, nie markup. */
const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Buduje treść maila z linkiem do resetu hasła (temat + wersja tekstowa + HTML).
 * Treść po polsku — to mail do użytkownika, nie klucz i18n.
 */
export const buildResetPasswordEmail = ({
  displayName,
  resetUrl,
}: ResetPasswordEmailParams): BuiltEmail => {
  const subject = 'Zmiana hasła — Prosto z Pola';
  const safeName = escapeHtml(displayName);

  const text = [
    `Cześć ${displayName}!`,
    '',
    'Otrzymaliśmy prośbę o zmianę hasła do Twojego konta w Prosto z Pola.',
    'Ustaw nowe hasło, otwierając poniższy link (ważny 24 godziny):',
    '',
    resetUrl,
    '',
    'Jeśli to nie Ty prosiłeś o zmianę hasła, zignoruj tę wiadomość — hasło pozostanie bez zmian.',
  ].join('\n');

  const html = `
  <div style="font-family:system-ui,Arial,sans-serif;max-width:520px;margin:0 auto;color:#1f2937;">
    <h1 style="font-size:20px;">Cześć ${safeName}!</h1>
    <p>Otrzymaliśmy prośbę o zmianę hasła do Twojego konta w <strong>Prosto z Pola</strong>.</p>
    <p>Ustaw nowe hasło, klikając przycisk poniżej (link ważny 24 godziny):</p>
    <p style="margin:24px 0;">
      <a href="${resetUrl}"
         style="background:#3f6212;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;">
        Ustaw nowe hasło
      </a>
    </p>
    <p style="font-size:13px;color:#6b7280;">
      Jeśli przycisk nie działa, skopiuj ten link do przeglądarki:<br>
      <a href="${resetUrl}">${resetUrl}</a>
    </p>
    <p style="font-size:13px;color:#6b7280;">
      Jeśli to nie Ty prosiłeś o zmianę hasła, zignoruj tę wiadomość — hasło pozostanie bez zmian.
    </p>
  </div>`;

  return { subject, text, html };
};
