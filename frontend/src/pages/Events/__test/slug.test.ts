import { describe, it, expect } from 'vitest';
import { slugify, buildEventPath, parseEventId } from '../slug';

describe('slugify', () => {
  it('zamienia polskie znaki na ASCII', () => {
    expect(slugify('Święto Jabłek')).toBe('swieto-jablek');
  });
  it('usuwa znaki specjalne i scala myślniki', () => {
    expect(slugify('Dzień „Otwarty"!!!')).toBe('dzien-otwarty');
  });
  it('pusty wynik dla samych znaków spoza zakresu', () => {
    expect(slugify('🍎🍎')).toBe('');
    expect(slugify('   ')).toBe('');
  });
});

describe('buildEventPath', () => {
  it('slug + id, gdy jest tytuł', () => {
    expect(buildEventPath(45, 'Święto Jabłek')).toBe('/wydarzenia/swieto-jablek-45');
  });
  it('samo id, gdy tytuł pusty lub bez liter', () => {
    expect(buildEventPath(45, null)).toBe('/wydarzenia/45');
    expect(buildEventPath(45, '🍎')).toBe('/wydarzenia/45');
  });
});

describe('parseEventId', () => {
  it('wyciąga końcowy numer ze slugu', () => {
    expect(parseEventId('swieto-jablek-45')).toBe(45);
    expect(parseEventId('45')).toBe(45);
  });
  it('null, gdy brak końcowego numeru', () => {
    expect(parseEventId('swieto-jablek')).toBeNull();
    expect(parseEventId('')).toBeNull();
  });
});
