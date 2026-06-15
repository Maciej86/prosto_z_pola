import { buildLinkEmail, escapeHtml, type BuiltEmail } from './build-link-email.js';

export interface ReviewReceivedEmailParams {
  /** Rolnik — odbiorca (powitanie). */
  farmerName: string;
  /** Autor opinii (nick klienta). */
  authorName: string;
  verdict: 'up' | 'down';
  comment: string | null;
  /** Link do panelu opinii. */
  url: string;
}

/** Mail do ROLNIKA o nowej opinii (łapka + treść komentarza, jeśli jest). */
export const buildReviewReceivedEmail = ({
  farmerName,
  authorName,
  verdict,
  comment,
  url,
}: ReviewReceivedEmailParams): BuiltEmail => {
  const verdictLabel = verdict === 'up' ? '👍 Polecam' : '👎 Nie polecam';
  return buildLinkEmail({
    subject: 'Nowa opinia o Twoim gospodarstwie — Prosto z Pola',
    displayName: farmerName,
    intro: `${escapeHtml(authorName)} wystawił Ci opinię: ${verdictLabel}.`,
    action: comment
      ? `Komentarz: „${escapeHtml(comment)}”. Zobacz wszystkie opinie w panelu:`
      : 'Zobacz wszystkie opinie w panelu:',
    buttonLabel: 'Moje opinie',
    url,
    footer: 'Reputacja pomaga klientom wybierać sprawdzonych rolników.',
  });
};
