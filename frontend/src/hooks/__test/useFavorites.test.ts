import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';

type UseFavoritesModule = typeof import('../useFavorites');

// Helper: reset modules, optionally seed localStorage, then import fresh module.
const freshHook = async (seed?: () => void): Promise<UseFavoritesModule['useFavorites']> => {
  localStorage.clear();
  vi.resetModules();
  if (seed) seed();
  const mod = await import('../useFavorites') as UseFavoritesModule;
  return mod.useFavorites;
};

describe('useFavorites', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('startuje pusto', async () => {
    const useFavorites = await freshHook();
    const { result } = renderHook(() => useFavorites());
    expect(result.current.offerIds).toEqual([]);
    expect(result.current.eventIds).toEqual([]);
  });

  it('toggle dodaje i ustawia najnowsze na początku', async () => {
    const useFavorites = await freshHook();
    const { result } = renderHook(() => useFavorites());
    act(() => result.current.toggle('offer', 1));
    act(() => result.current.toggle('offer', 2));
    expect(result.current.offerIds).toEqual([2, 1]);
    expect(result.current.isFavorite('offer', 1)).toBe(true);
  });

  it('toggle drugi raz usuwa', async () => {
    const useFavorites = await freshHook();
    const { result } = renderHook(() => useFavorites());
    act(() => result.current.toggle('event', 5));
    act(() => result.current.toggle('event', 5));
    expect(result.current.eventIds).toEqual([]);
    expect(result.current.isFavorite('event', 5)).toBe(false);
  });

  it('remove kasuje konkretne id', async () => {
    const useFavorites = await freshHook();
    const { result } = renderHook(() => useFavorites());
    act(() => result.current.toggle('offer', 1));
    act(() => result.current.toggle('offer', 2));
    act(() => result.current.remove('offer', 1));
    expect(result.current.offerIds).toEqual([2]);
  });

  it('toleruje uszkodzony JSON w localStorage', async () => {
    const useFavorites = await freshHook(() => {
      localStorage.setItem('pzp.fav.offers', '{nie-json');
    });
    const { result } = renderHook(() => useFavorites());
    expect(result.current.offerIds).toEqual([]);
  });

  it('odrzuca nie-liczby z zapisanej tablicy', async () => {
    const useFavorites = await freshHook(() => {
      localStorage.setItem('pzp.fav.offers', '[1,"x",2,null]');
    });
    const { result } = renderHook(() => useFavorites());
    expect(result.current.offerIds).toEqual([1, 2]);
  });
});
