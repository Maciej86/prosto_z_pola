import { describe, it, expect } from 'vitest';
import { SECURITY_NOTICE } from '../build-link-email';
import { buildVerifyEmail } from '../verify-email';
import { buildResetPasswordEmail } from '../reset-password-email';
import { buildReservationCreatedEmail } from '../reservation-created-email';
import { buildReservationConfirmedEmail } from '../reservation-confirmed-email';
import { buildReviewReceivedEmail } from '../review-received-email';

// Każdy mail MUSI zawierać notę bezpieczeństwa (antyphishing) — w HTML i w wersji tekstowej.
// Gdy powstanie nowy szablon maila, dopisz go tu, żeby test pilnował noty.
const emails = [
  { name: 'verify', mail: buildVerifyEmail({ displayName: 'Tester', verifyUrl: 'http://x/verify?token=a' }) },
  { name: 'reset', mail: buildResetPasswordEmail({ displayName: 'Tester', resetUrl: 'http://x/reset-hasla?token=a' }) },
  {
    name: 'reservation-created',
    mail: buildReservationCreatedEmail({
      farmerName: 'Tester',
      customerName: 'Klient',
      offerTitle: 'Jabłka',
      qtySummary: '2 skrzynka (kg)',
      url: 'http://x/konto/rezerwacje',
    }),
  },
  {
    name: 'reservation-confirmed',
    mail: buildReservationConfirmedEmail({
      customerName: 'Klient',
      farmName: 'Gospodarstwo Testowe',
      offerTitle: 'Jabłka',
      qtySummary: '2 skrzynka (kg)',
      url: 'http://x/konto/rezerwacje',
    }),
  },
  {
    name: 'review-received',
    mail: buildReviewReceivedEmail({
      farmerName: 'Tester',
      authorName: 'Klient',
      verdict: 'up',
      comment: 'Super jabłka!',
      url: 'http://x/konto/opinie',
    }),
  },
];

describe('nota bezpieczeństwa w mailach', () => {
  for (const { name, mail } of emails) {
    it(`${name}: nota jest w HTML`, () => {
      expect(mail.html).toContain(SECURITY_NOTICE);
    });
    it(`${name}: nota jest w wersji tekstowej`, () => {
      expect(mail.text).toContain(SECURITY_NOTICE);
    });
  }
});
