import { describe, it, expect } from 'vitest';
import { buildUsersFilter } from '../list_users.js';

describe('buildUsersFilter', () => {
  it('all bez szukajki → pusty warunek', () => {
    const f = buildUsersFilter('all', undefined);
    expect(f.sql).toBe('');
    expect(f.params).toEqual({});
  });

  it('filtr roli → warunek na role + param', () => {
    const f = buildUsersFilter('farmer', undefined);
    expect(f.sql).toContain('role = :role');
    expect(f.params.role).toBe('farmer');
  });

  it('blocked → warunek na blocked_at IS NOT NULL, bez param role', () => {
    const f = buildUsersFilter('blocked', undefined);
    expect(f.sql).toContain('blocked_at IS NOT NULL');
    expect(f.sql).not.toContain('role =');
    expect(f.params).toEqual({});
  });

  it('blocked + szukajka → status zablokowania ORAZ LIKE', () => {
    const f = buildUsersFilter('blocked', 'ola');
    expect(f.sql).toContain('blocked_at IS NOT NULL');
    expect(f.sql).toContain('LIKE :q');
    expect(f.params).toEqual({ q: '%ola%' });
  });

  it('szukajka → LIKE po display_name i email z parametrem %q%', () => {
    const f = buildUsersFilter('all', 'ola');
    expect(f.sql).toContain('display_name LIKE :q');
    expect(f.sql).toContain('email LIKE :q');
    expect(f.params.q).toBe('%ola%');
  });

  it('rola + szukajka → oba warunki', () => {
    const f = buildUsersFilter('customer', 'a@b');
    expect(f.sql).toContain('role = :role');
    expect(f.sql).toContain('LIKE :q');
    expect(f.params).toEqual({ role: 'customer', q: '%a@b%' });
  });

  it('escapuje wildcardy LIKE (% _ \\) w szukajce + dokłada ESCAPE', () => {
    const f = buildUsersFilter('all', '50%_a\\b');
    // każdy znak specjalny poprzedzony pojedynczym backslashem; wokół owijające %
    expect(f.params.q).toBe('%50\\%\\_a\\\\b%');
    expect(f.sql).toContain("ESCAPE '\\\\'");
  });
});
