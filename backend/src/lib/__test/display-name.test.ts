import { describe, it, expect } from 'vitest';
import { normalizeDisplayName } from '../display-name';

describe('normalizeDisplayName', () => {
  it('ignoruje wielkość liter', () => {
    expect(normalizeDisplayName('Tester')).toBe('tester');
    expect(normalizeDisplayName('TESTER')).toBe('tester');
    expect(normalizeDisplayName('tester')).toBe('tester');
  });

  it('usuwa spacje, podkreślenia, myślniki i interpunkcję', () => {
    const ref = normalizeDisplayName('Tester');
    expect(normalizeDisplayName('Te ster')).toBe(ref);
    expect(normalizeDisplayName('T-ester')).toBe(ref);
    expect(normalizeDisplayName('Tester_')).toBe(ref);
    expect(normalizeDisplayName('T.e.s.t.e.r')).toBe(ref);
    expect(normalizeDisplayName('  Tester  ')).toBe(ref);
  });

  it('zachowuje polskie diakrytyki — różne nicki pozostają różne', () => {
    expect(normalizeDisplayName('Paweł')).not.toBe(normalizeDisplayName('Pawel'));
    expect(normalizeDisplayName('Paweł')).toBe('paweł');
  });

  it('zachowuje cyfry jako znaczące', () => {
    expect(normalizeDisplayName('jan2024')).toBe('jan2024');
    expect(normalizeDisplayName('Tester1')).not.toBe(normalizeDisplayName('Tester'));
  });

  it('nick złożony wyłącznie ze znaków interpunkcyjnych → pusty string', () => {
    expect(normalizeDisplayName('---')).toBe('');
  });
});
