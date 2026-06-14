import { describe, it, expect } from 'vitest';
import { updateLocationSchema } from '../schemas';

describe('updateLocationSchema', () => {
  it('akceptuje pełną lokalizację', () => {
    expect(updateLocationSchema.safeParse({ lat: 52.1, lng: 19.2, address: 'Pole 1', directions: 'przy lipie' }).success).toBe(true);
  });
  it('akceptuje puste współrzędne (oba null)', () => {
    expect(updateLocationSchema.safeParse({ lat: null, lng: null, address: null, directions: null }).success).toBe(true);
  });
  it('odrzuca połowę współrzędnych', () => {
    expect(updateLocationSchema.safeParse({ lat: 52.1, lng: null, address: null, directions: null }).success).toBe(false);
  });
  it('odrzuca lat poza zakresem', () => {
    expect(updateLocationSchema.safeParse({ lat: 120, lng: 19, address: null, directions: null }).success).toBe(false);
  });
  it('odrzuca za długi adres', () => {
    expect(updateLocationSchema.safeParse({ lat: null, lng: null, address: 'x'.repeat(256), directions: null }).success).toBe(false);
  });
});
