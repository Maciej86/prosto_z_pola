import { useCallback, useSyncExternalStore } from 'react';

export type FavoriteType = 'offer' | 'event';

const KEY: Record<FavoriteType, string> = {
  offer: 'pzp.fav.offers',
  event: 'pzp.fav.events',
};

interface FavState {
  offer: number[];
  event: number[];
}

/** Odczyt tablicy ID z localStorage; uszkodzony JSON / nie-liczby → bezpiecznie [] / przefiltrowane. */
const read = (type: FavoriteType): number[] => {
  try {
    const raw = localStorage.getItem(KEY[type]);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x): x is number => Number.isInteger(x)) : [];
  } catch {
    return [];
  }
};

// Moduł-store: jedno źródło prawdy współdzielone przez wszystkie zamontowane serca.
// snapshot ma STABILNĄ referencję między renderami — zmienia się dopiero przy zapisie,
// co jest wymogiem useSyncExternalStore (inaczej pętla renderów).
let snapshot: FavState = { offer: read('offer'), event: read('event') };
const listeners = new Set<() => void>();

const emit = (): void => {
  for (const l of listeners) l();
};

const write = (type: FavoriteType, ids: number[]): void => {
  localStorage.setItem(KEY[type], JSON.stringify(ids));
  snapshot = { ...snapshot, [type]: ids };
  emit();
};

const refresh = (): void => {
  snapshot = { offer: read('offer'), event: read('event') };
  emit();
};

// Inna KARTA przeglądarki zmieniła ulubione → przeładuj store. Rejestrujemy raz na moduł.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY.offer || e.key === KEY.event) refresh();
  });
}

const subscribe = (cb: () => void): (() => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const getSnapshot = (): FavState => snapshot;

export const useFavorites = () => {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const toggle = useCallback((type: FavoriteType, id: number): void => {
    const cur = snapshot[type];
    write(type, cur.includes(id) ? cur.filter((x) => x !== id) : [id, ...cur]);
  }, []);

  const remove = useCallback((type: FavoriteType, id: number): void => {
    write(type, snapshot[type].filter((x) => x !== id));
  }, []);

  const isFavorite = (type: FavoriteType, id: number): boolean => state[type].includes(id);

  return { offerIds: state.offer, eventIds: state.event, isFavorite, toggle, remove };
};
