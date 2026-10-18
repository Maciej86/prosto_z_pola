import { describe, it, expect } from 'vitest';
import { decryptSecret, encryptSecret, last4, SecretsKeyMissingError } from '../secrets';

const KEY = 'a'.repeat(64);

describe('secrets', () => {
  it('szyfruje i odszyfrowuje; ten sam tekst daje różne szyfrogramy (losowe IV)', () => {
    const a = encryptSecret('gsk_tajny_klucz', KEY);
    const b = encryptSecret('gsk_tajny_klucz', KEY);
    expect(a).not.toBe(b);
    expect(a).not.toContain('gsk_tajny_klucz');
    expect(decryptSecret(a, KEY)).toBe('gsk_tajny_klucz');
  });

  it('podmieniony szyfrogram albo inny klucz → błąd (GCM wykrywa manipulację)', () => {
    const enc = encryptSecret('sekret', KEY);
    const parts = enc.split(':');
    parts[3] = Buffer.from('zmienione').toString('base64');
    expect(() => decryptSecret(parts.join(':'), KEY)).toThrow();
    expect(() => decryptSecret(enc, 'b'.repeat(64))).toThrow();
  });

  it('bez poprawnego SECRETS_KEY → SecretsKeyMissingError', () => {
    expect(() => encryptSecret('x', '')).toThrow(SecretsKeyMissingError);
    expect(() => encryptSecret('x', 'za-krotki')).toThrow(SecretsKeyMissingError);
  });

  it('last4 pokazuje tylko końcówkę', () => {
    expect(last4('gsk_1234abcd')).toBe('abcd');
  });
});
