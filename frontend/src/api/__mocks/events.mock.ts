import type { Event } from '../../types/models';
import { mockDelay } from './mockDelay';

/** MOCK wydarzeń. Docelowo GET /api/events… */
const EVENTS: Event[] = [
  {
    id: 301,
    title: 'Dzień otwarty w sadzie',
    description: 'Zwiedzanie sadu, degustacja jabłek, samodzielny zbiór.',
    startsAt: '2026-06-20T10:00:00.000Z',
    endsAt: '2026-06-20T16:00:00.000Z',
    locationName: 'Gospodarstwo Testowe, Mazury',
    organizerId: 1,
    organizerName: 'Gospodarstwo Testowe',
  },
  {
    id: 302,
    title: 'Zbiory truskawek',
    description: 'Samodzielny zbiór truskawek prosto z pola.',
    startsAt: '2026-07-02T08:00:00.000Z',
    endsAt: null,
    locationName: 'Gospodarstwo Testowe, Mazury',
    organizerId: 1,
    organizerName: 'Gospodarstwo Testowe',
  },
  // Wydarzenie organizowane przez INNEGO rolnika, w którym bierze udział
  // zarówno klient (23), jak i nasz rolnik (1) — lista „biorę udział".
  {
    id: 303,
    title: 'Targ sąsiedzki — Pole pod Lasem',
    description: 'Wspólny targ lokalnych gospodarstw.',
    startsAt: '2026-06-18T09:00:00.000Z',
    endsAt: '2026-06-18T13:00:00.000Z',
    locationName: 'Pole pod Lasem',
    organizerId: 7,
    organizerName: 'Pole pod Lasem',
  },
];

const bySoonest = (a: Event, b: Event) =>
  new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();

/** Wydarzenia, które zalogowany ROLNIK sam organizuje (zakładka „organizuję"). */
export const fetchOrganizedEvents = (): Promise<Event[]> =>
  mockDelay(EVENTS.filter((e) => e.organizerId === 1).sort(bySoonest));

/** Wydarzenia, w których zalogowany użytkownik bierze udział (organizowane przez innych). */
export const fetchAttendingEvents = (): Promise<Event[]> =>
  mockDelay(EVENTS.filter((e) => e.organizerId !== 1).sort(bySoonest));
