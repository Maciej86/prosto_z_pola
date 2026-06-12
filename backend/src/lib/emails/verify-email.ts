import { buildLinkEmail, type BuiltEmail } from './build-link-email.js';

export interface VerifyEmailParams {
  displayName: string;
  verifyUrl: string;
}

export type { BuiltEmail };

/** Treść maila potwierdzającego adres (wspólny layout — patrz build-link-email.ts). */
export const buildVerifyEmail = ({ displayName, verifyUrl }: VerifyEmailParams): BuiltEmail =>
  buildLinkEmail({
    subject: 'Potwierdź swój adres e-mail — Prosto z Pola',
    displayName,
    intro: 'Dziękujemy za rejestrację w Prosto z Pola.',
    action: 'Potwierdź swój adres e-mail, klikając przycisk poniżej (link ważny 24 godziny):',
    buttonLabel: 'Potwierdzam adres e-mail',
    url: verifyUrl,
    footer: 'Jeśli to nie Ty zakładałeś konto, zignoruj tę wiadomość.',
  });
