export interface BuiltEmail {
  subject: string;
  text: string;
  html: string;
}

/** Escapuje znaki HTML — displayName trafia do treści maila jako tekst, nie markup. */
export const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface LinkEmailParams {
  subject: string;
  displayName: string;
  /** Zdanie wprowadzające, np. „Dziękujemy za rejestrację…". */
  intro: string;
  /** Zachęta do kliknięcia, np. „Potwierdź adres, klikając poniżej (link ważny 24 h):". */
  action: string;
  /** Etykieta przycisku, np. „Potwierdzam adres e-mail". */
  buttonLabel: string;
  /** Link z surowym tokenem. */
  url: string;
  /** Stopka, np. „Jeśli to nie Ty…". */
  footer: string;
}

/**
 * Buduje mail z linkiem (temat + wersja tekstowa + HTML) we wspólnym layoucie —
 * używany przez maile weryfikacji adresu i resetu hasła. `intro/action/footer`
 * to zaufane literały z kodu (bez escapowania); escapujemy tylko `displayName`.
 */
export const buildLinkEmail = ({
  subject,
  displayName,
  intro,
  action,
  buttonLabel,
  url,
  footer,
}: LinkEmailParams): BuiltEmail => {
  const safeName = escapeHtml(displayName);

  const text = [`Cześć ${displayName}!`, '', intro, action, '', url, '', footer].join('\n');

  const html = `
  <div style="font-family:system-ui,Arial,sans-serif;max-width:520px;margin:0 auto;color:#1f2937;">
    <h1 style="font-size:20px;">Cześć ${safeName}!</h1>
    <p>${intro}</p>
    <p>${action}</p>
    <p style="margin:24px 0;">
      <a href="${url}"
         style="background:#3f6212;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;">
        ${buttonLabel}
      </a>
    </p>
    <p style="font-size:13px;color:#6b7280;">
      Jeśli przycisk nie działa, skopiuj ten link do przeglądarki:<br>
      <a href="${url}">${url}</a>
    </p>
    <p style="font-size:13px;color:#6b7280;">${footer}</p>
  </div>`;

  return { subject, text, html };
};
