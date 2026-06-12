import { describe, it, expect } from 'vitest';
import { buildVerifyEmail } from '../verify-email';

describe('buildVerifyEmail', () => {
  const mail = buildVerifyEmail({
    displayName: 'Janek',
    verifyUrl: 'http://localhost:5173/verify?token=abc123',
  });

  it('ma niepusty temat', () => {
    expect(mail.subject.length).toBeGreaterThan(0);
  });

  it('wersja HTML zawiera nick i link', () => {
    expect(mail.html).toContain('Janek');
    expect(mail.html).toContain('http://localhost:5173/verify?token=abc123');
  });

  it('wersja tekstowa zawiera link', () => {
    expect(mail.text).toContain('http://localhost:5173/verify?token=abc123');
  });

  it('escapuje znaki HTML w nicku (ochrona przed wstrzyknięciem)', () => {
    const evil = buildVerifyEmail({
      displayName: '<img src=x onerror=alert(1)>',
      verifyUrl: 'http://localhost:5173/verify?token=x',
    });
    expect(evil.html).not.toContain('<img src=x');
    expect(evil.html).toContain('&lt;img src=x');
  });
});
