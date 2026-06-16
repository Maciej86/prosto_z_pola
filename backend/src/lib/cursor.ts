/** Nieprzezroczysty kursor paginacji: znacznik ostatniego rekordu (wartość sortująca + id). */
export interface Cursor {
  value: string; // wartość kolumny sortującej (ISO timestamp) ostatniego rekordu
  id: number;
}

/** Strona wyników: pozycje + kursor następnej strony (null = koniec). */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Koduje (value,id) na base64url. `value` to ISO timestamp; id z końca po ostatnim `|`. */
export const encodeCursor = (value: string, id: number): string =>
  Buffer.from(`${value}|${id}`, 'utf8').toString('base64url');

/** Dekoduje kursor; zepsute/puste wejście → null (wołający traktuje jak pierwszą stronę). */
export const decodeCursor = (raw: string): Cursor | null => {
  if (!raw) return null;
  try {
    const decoded = Buffer.from(raw, 'base64url').toString('utf8');
    const sep = decoded.lastIndexOf('|');
    if (sep === -1) return null;
    const value = decoded.slice(0, sep);
    const id = Number(decoded.slice(sep + 1));
    if (!value || !Number.isInteger(id)) return null;
    return { value, id };
  } catch {
    return null;
  }
};
