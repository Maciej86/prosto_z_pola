import { buildLinkEmail, type BuiltEmail } from './build-link-email.js';

export interface ResetPasswordEmailParams {
  displayName: string;
  resetUrl: string;
}

/** Treść maila z linkiem do resetu hasła (wspólny layout — patrz build-link-email.ts). */
export const buildResetPasswordEmail = ({
  displayName,
  resetUrl,
}: ResetPasswordEmailParams): BuiltEmail =>
  buildLinkEmail({
    subject: 'Zmiana hasła — Prosto z Pola',
    displayName,
    intro: 'Otrzymaliśmy prośbę o zmianę hasła do Twojego konta w Prosto z Pola.',
    action: 'Ustaw nowe hasło, klikając przycisk poniżej (link ważny 24 godziny):',
    buttonLabel: 'Ustaw nowe hasło',
    url: resetUrl,
    footer: 'Jeśli to nie Ty prosiłeś o zmianę hasła, zignoruj tę wiadomość — hasło pozostanie bez zmian.',
  });
