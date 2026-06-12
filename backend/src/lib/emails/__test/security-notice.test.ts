import { describe, it, expect } from 'vitest';
import { SECURITY_NOTICE } from '../build-link-email';
import { buildVerifyEmail } from '../verify-email';
import { buildResetPasswordEmail } from '../reset-password-email';

// Każdy mail MUSI zawierać notę bezpieczeństwa (antyphishing) — w HTML i w wersji tekstowej.
// Gdy powstanie nowy szablon maila, dopisz go tu, żeby test pilnował noty.
const emails = [
  { name: 'verify', mail: buildVerifyEmail({ displayName: 'Tester', verifyUrl: 'http://x/verify?token=a' }) },
  { name: 'reset', mail: buildResetPasswordEmail({ displayName: 'Tester', resetUrl: 'http://x/reset-hasla?token=a' }) },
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
