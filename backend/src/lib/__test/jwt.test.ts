import { describe, it, expect, vi } from 'vitest';

// env.ts wymaga JWT_ACCESS_SECRET (required) — ustawiamy zanim zaimportujemy moduł.
vi.stubEnv('JWT_ACCESS_SECRET', 'test-secret-do-podpisu');
vi.stubEnv('JWT_ACCESS_TTL', '15m');
// env.ts woła też required('MYSQL_*') — uzupełniamy, żeby import nie wybuchł.
vi.stubEnv('MYSQL_HOST', 'localhost');
vi.stubEnv('MYSQL_USER', 'root');
vi.stubEnv('MYSQL_PASSWORD', 'test');
vi.stubEnv('MYSQL_DATABASE', 'test');

const { signAccessToken, verifyAccessToken } = await import('../jwt');

describe('signAccessToken / verifyAccessToken', () => {
  it('podpisany token daje się zweryfikować i zwraca payload (sub, role)', () => {
    const token = signAccessToken({ sub: 42, role: 'farmer' });
    expect(typeof token).toBe('string');
    const payload = verifyAccessToken(token);
    expect(payload.sub).toBe(42);
    expect(payload.role).toBe('farmer');
  });

  it('token zmanipulowany / z innym sekretem → null', () => {
    const token = signAccessToken({ sub: 1, role: 'customer' });
    // psujemy ostatni znak podpisu
    const tampered = token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a');
    expect(verifyAccessToken(tampered)).toBeNull();
  });

  it('śmieci zamiast tokenu → null (nie rzuca wyjątkiem)', () => {
    expect(verifyAccessToken('to-nie-jest-jwt')).toBeNull();
  });
});
