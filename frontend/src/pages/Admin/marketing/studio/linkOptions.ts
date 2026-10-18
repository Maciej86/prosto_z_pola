// Podpowiedzi stron docelowych dla postów (nasze landingi i katalog). Można wpisać własną ścieżkę.
export const LINK_SUGGESTIONS = [
  '/',
  '/o-nas',
  '/kupuj',
  '/sprzedawaj',
  '/sprzedawaj?dla=gospodarstwo',
  '/sprzedawaj?dla=wytworca',
  '/sprzedawaj?dla=ogrodek',
  '/wydarzenia',
];

/** Grupowanie postów po miesiącu planowanej daty („2027-05” / null = bez terminu). */
export const monthKey = (plannedFor: string | null): string | null => (plannedFor ? plannedFor.slice(0, 7) : null);

const monthFmt = new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric' });
/** „maj 2027” z klucza „2027-05”. */
export const monthLabel = (key: string): string => monthFmt.format(new Date(`${key}-01T12:00:00`));
