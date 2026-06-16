import { describe, it, expect } from 'vitest';
import { encodeCursor, decodeCursor } from '../cursor.js';

describe('cursor', () => {
  it('round-trip: encode → decode zwraca te same wartości', () => {
    const raw = encodeCursor('2026-06-16T07:00:00.000Z', 42);
    expect(decodeCursor(raw)).toEqual({ value: '2026-06-16T07:00:00.000Z', id: 42 });
  });

  it('zepsute wejście → null (traktujemy jak brak kursora)', () => {
    expect(decodeCursor('')).toBeNull();
    expect(decodeCursor('!!!nie-base64!!!@@@')).toBeNull();
    expect(decodeCursor(encodeCursor('x', Number.NaN))).toBeNull();
  });

  it('value z separatorem | nie psuje dekodowania (id z końca)', () => {
    const raw = encodeCursor('a|b|c', 7);
    expect(decodeCursor(raw)).toEqual({ value: 'a|b|c', id: 7 });
  });
});
