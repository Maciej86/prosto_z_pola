export interface BuiltEmail {
  subject: string;
  text: string;
  html: string;
}

/** Escapuje znaki HTML — displayName trafia do treści maila jako tekst, nie markup. */
export const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Kolory z motywu aplikacji (frontend/src/core/theme.ts) — trzymane tu na sztywno,
// bo mail nie ma dostępu do motywu Mantine. Zmieniasz paletę → zaktualizuj też tutaj.
const COLOR = {
  bg: '#f4efe3', // tło wiadomości (paper)
  card: '#ffffff', // karta z treścią
  border: '#d9cfb8', // linie (line)
  ink: '#20271f', // tekst główny (ink)
  muted: '#8a8170', // tekst drugorzędny (stonowany)
  brand: '#21402c', // logotyp (forest 9)
  accent: '#d9482b', // przycisk / akcent (tomato 6)
  onAccent: '#ffffff', // tekst na przycisku
} as const;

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

const SANS = "Arial, 'Helvetica Neue', Helvetica, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

/**
 * Stała nota bezpieczeństwa (antyphishing). Wstrzykiwana do KAŻDEGO maila przez
 * `buildLinkEmail`, więc każdy szablon korzystający z tego buildera ma ją z automatu.
 * Eksportowana, by test mógł egzekwować jej obecność w każdym mailu.
 */
export const SECURITY_NOTICE =
  'Pamiętaj: nikt z obsługi Prosto z Pola nigdy nie poprosi Cię o hasło — ani w mailu, ani telefonicznie. Nie podawaj nikomu swojego hasła.';

/**
 * Buduje mail z linkiem (temat + wersja tekstowa + HTML) we wspólnym layoucie —
 * używany przez maile weryfikacji adresu i resetu hasła.
 *
 * Założenia (max zgodność z klientami poczty, w tym Outlook):
 *  - układ na tabelach (role="presentation"), style WYŁĄCZNIE inline,
 *  - kolory z palety motywu (patrz COLOR), `bgcolor` też jako atrybut (Outlook),
 *  - czcionki web-safe (serif na nagłówki = editorial vibe, sans na treść),
 *  - brak obrazów/tła (często blokowane); „bulletproof" przycisk + link zapasowy,
 *  - meta utf-8 dla polskich znaków.
 * `intro/action/footer` to zaufane literały z kodu (bez escapowania); escapujemy `displayName`.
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

  const text = [
    `Cześć ${displayName}!`,
    '',
    intro,
    action,
    '',
    url,
    '',
    footer,
    '',
    SECURITY_NOTICE,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:${COLOR.bg};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${COLOR.bg};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <!-- logotyp -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
          <tr>
            <td style="padding:0 4px 16px;font-family:${SERIF};font-size:18px;font-weight:bold;color:${COLOR.brand};">
              Prosto z Pola
              <span style="font-family:${SANS};font-size:12px;font-weight:normal;color:${COLOR.muted};">&nbsp;· skup po stronie rolnika</span>
            </td>
          </tr>
        </table>
        <!-- karta -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLOR.card}" style="max-width:520px;background-color:${COLOR.card};border:1px solid ${COLOR.border};border-radius:12px;">
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px;font-family:${SERIF};font-size:22px;line-height:1.3;color:${COLOR.ink};">Cześć ${safeName}!</h1>
              <p style="margin:0 0 12px;font-family:${SANS};font-size:15px;line-height:1.6;color:${COLOR.ink};">${intro}</p>
              <p style="margin:0 0 8px;font-family:${SANS};font-size:15px;line-height:1.6;color:${COLOR.ink};">${action}</p>
              <!-- przycisk (bulletproof) -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:24px auto;">
                <tr>
                  <td align="center" bgcolor="${COLOR.accent}" style="border-radius:8px;">
                    <a href="${url}" target="_blank" style="display:inline-block;padding:13px 28px;font-family:${SANS};font-size:15px;font-weight:bold;color:${COLOR.onAccent};text-decoration:none;border-radius:8px;">${buttonLabel}</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 4px;font-family:${SANS};font-size:13px;line-height:1.6;color:${COLOR.muted};">
                Jeśli przycisk nie działa, skopiuj ten link do przeglądarki:
              </p>
              <p style="margin:0 0 24px;font-family:${SANS};font-size:13px;line-height:1.6;word-break:break-all;">
                <a href="${url}" target="_blank" style="color:${COLOR.accent};">${url}</a>
              </p>
              <hr style="border:none;border-top:1px solid ${COLOR.border};margin:0 0 16px;">
              <p style="margin:0 0 16px;font-family:${SANS};font-size:13px;line-height:1.6;color:${COLOR.muted};">${footer}</p>
              <!-- nota bezpieczeństwa (antyphishing) -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLOR.bg}" style="background-color:${COLOR.bg};border-radius:8px;">
                <tr>
                  <td style="padding:12px 14px;font-family:${SANS};font-size:12px;line-height:1.6;color:${COLOR.ink};">
                    🔒 ${SECURITY_NOTICE}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
        <!-- stopka pod kartą -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
          <tr>
            <td style="padding:16px 4px 0;font-family:${SANS};font-size:12px;line-height:1.5;color:${COLOR.muted};">
              Prosto z Pola — polskie produkty prosto od rolnika.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
};
