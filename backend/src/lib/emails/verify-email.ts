export interface VerifyEmailParams {
  displayName: string;
  verifyUrl: string;
}

export interface BuiltEmail {
  subject: string;
  text: string;
  html: string;
}

/** Escapuje znaki HTML — displayName trafia do treści maila jako tekst, nie markup. */
const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Buduje treść maila potwierdzającego adres (temat + wersja tekstowa + HTML).
 * Treść po polsku — to mail do użytkownika, nie klucz i18n.
 */
export const buildVerifyEmail = ({ displayName, verifyUrl }: VerifyEmailParams): BuiltEmail => {
  const subject = 'Potwierdź swój adres e-mail — Prosto z Pola';
  const safeName = escapeHtml(displayName);

  const text = [
    `Cześć ${displayName}!`,
    '',
    'Dziękujemy za rejestrację w Prosto z Pola.',
    'Potwierdź swój adres e-mail, otwierając poniższy link (ważny 24 godziny):',
    '',
    verifyUrl,
    '',
    'Jeśli to nie Ty zakładałeś konto, zignoruj tę wiadomość.',
  ].join('\n');

  const html = `
  <div style="font-family:system-ui,Arial,sans-serif;max-width:520px;margin:0 auto;color:#1f2937;">
    <h1 style="font-size:20px;">Cześć ${safeName}!</h1>
    <p>Dziękujemy za rejestrację w <strong>Prosto z Pola</strong>.</p>
    <p>Potwierdź swój adres e-mail, klikając przycisk poniżej (link ważny 24 godziny):</p>
    <p style="margin:24px 0;">
      <a href="${verifyUrl}"
         style="background:#3f6212;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;">
        Potwierdzam adres e-mail
      </a>
    </p>
    <p style="font-size:13px;color:#6b7280;">
      Jeśli przycisk nie działa, skopiuj ten link do przeglądarki:<br>
      <a href="${verifyUrl}">${verifyUrl}</a>
    </p>
    <p style="font-size:13px;color:#6b7280;">Jeśli to nie Ty zakładałeś konto, zignoruj tę wiadomość.</p>
  </div>`;

  return { subject, text, html };
};
