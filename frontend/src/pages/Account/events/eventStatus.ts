export type EventStatus = 'ongoing' | 'upcoming' | 'ended';

/** Kolor badge'a statusu — jedno źródło prawdy dla panelu i strony rolnika. */
export const EVENT_STATUS_COLOR: Record<EventStatus, string> = {
  ongoing: 'forest',
  upcoming: 'blue',
  ended: 'gray',
};

/** Wariant badge'a: trwające wyróżnione (filled), pozostałe light. */
export const eventStatusVariant = (s: EventStatus): 'filled' | 'light' =>
  s === 'ongoing' ? 'filled' : 'light';

/**
 * Status wydarzenia względem `now` (domyślnie teraz) na podstawie startu i opcjonalnego końca:
 * - `upcoming` (nadchodzące) — jeszcze się nie zaczęło,
 * - `ongoing` (trwające) — trwa teraz,
 * - `ended` (zakończone) — już minęło.
 *
 * Bez godziny końca traktujemy wydarzenie jako aktywne przez CAŁY dzień zdarzenia (od startu do
 * końca tego dnia) — wydarzenie całodniowe pokazuje „trwające" w swoim dniu.
 */
export const eventStatus = (
  startsAt: string,
  endsAt: string | null,
  now: Date = new Date(),
): EventStatus => {
  const start = new Date(startsAt);
  if (endsAt) {
    const end = new Date(endsAt);
    if (now < start) return 'upcoming';
    if (now > end) return 'ended';
    return 'ongoing';
  }
  const endOfDay = new Date(start);
  endOfDay.setHours(23, 59, 59, 999);
  if (now > endOfDay) return 'ended';
  if (now < start) return 'upcoming';
  return 'ongoing';
};
