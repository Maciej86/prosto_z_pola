import { describe, it, expect, vi, afterEach } from 'vitest';
import { geocodeAddress } from '../geocode';

afterEach(() => vi.restoreAllMocks());

describe('geocodeAddress', () => {
  it('mapuje wyniki Nominatim na { label, lat, lng }', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([
        { display_name: 'Kraków, Polska', lat: '50.06', lon: '19.94' },
      ]), { status: 200 }),
    );
    const res = await geocodeAddress('Kraków');
    expect(res).toEqual([{ label: 'Kraków, Polska', lat: 50.06, lng: 19.94 }]);
  });

  it('rzuca przy odpowiedzi nie-200', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 500 }));
    await expect(geocodeAddress('x')).rejects.toBeTruthy();
  });
});
