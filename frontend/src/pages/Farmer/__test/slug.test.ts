import { describe, it, expect } from 'vitest';
import { slugify, buildFarmerPath, parseFarmerId } from '../slug';

describe('slugify', () => {
  it('zamienia polskie znaki na ASCII', () => {
    expect(slugify('Zielone Pole Łąka')).toBe('zielone-pole-laka');
  });
  it('usuwa znaki specjalne i scala myślniki', () => {
    expect(slugify('Gospodarstwo „Pod Różą"!!!')).toBe('gospodarstwo-pod-roza');
  });
  it('pusty wynik dla samych znaków spoza zakresu', () => {
    expect(slugify('🍎🍎')).toBe('');
    expect(slugify('   ')).toBe('');
  });
});

describe('buildFarmerPath', () => {
  it('slug + id, gdy jest nazwa', () => {
    expect(buildFarmerPath(42, 'Zielone Pole')).toBe('/gospodarstwo/zielone-pole-42');
  });
  it('samo id, gdy nazwa pusta lub bez liter', () => {
    expect(buildFarmerPath(42, null)).toBe('/gospodarstwo/42');
    expect(buildFarmerPath(42, '🍎')).toBe('/gospodarstwo/42');
  });
});

describe('parseFarmerId', () => {
  it('wyciąga końcowy numer ze slugu', () => {
    expect(parseFarmerId('zielone-pole-42')).toBe(42);
    expect(parseFarmerId('42')).toBe(42);
  });
  it('null, gdy brak końcowego numeru', () => {
    expect(parseFarmerId('zielone-pole')).toBeNull();
    expect(parseFarmerId('')).toBeNull();
  });
});
