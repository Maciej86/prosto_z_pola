import { describe, it, expect } from 'vitest';
import { createVerificationToken, hashToken } from '../tokens';

describe('hashToken', () => {
  it('jest deterministyczny i zwraca 64 znaki hex (SHA-256)', () => {
    const a = hashToken('abc');
    const b = hashToken('abc');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('różne wejście → różny hash', () => {
    expect(hashToken('abc')).not.toBe(hashToken('abd'));
  });
});

describe('createVerificationToken', () => {
  it('zwraca surowy token (64 hex) oraz jego hash zgodny z hashToken', () => {
    const { raw, hash } = createVerificationToken();
    expect(raw).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashToken(raw));
  });

  it('kolejne wywołania dają różne tokeny', () => {
    expect(createVerificationToken().raw).not.toBe(createVerificationToken().raw);
  });
});
