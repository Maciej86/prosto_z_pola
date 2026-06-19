import { describe, expect, it } from 'vitest';
import { parseAttendToken } from '../schemas';

describe('parseAttendToken', () => {
  it('poprawny uuid → zwraca token', () => {
    const uuid = '3f7c2b1e-9a4d-4c2e-8b1a-2d6e5f4c3b2a';
    expect(parseAttendToken(uuid)).toBe(uuid);
  });
  it('śmieci / brak → null', () => {
    expect(parseAttendToken('abc')).toBeNull();
    expect(parseAttendToken(undefined)).toBeNull();
    expect(parseAttendToken(123)).toBeNull();
  });
});
