import { describe, expect, it } from 'vitest';
import { mapEventRow, type EventDbRow } from '../event_select';

const row = (over: Partial<EventDbRow> = {}): EventDbRow =>
  ({
    id: 5, title: 'Dzień otwarty', description: null,
    eventDate: '2026-09-10', timeFrom: '10:00', timeTo: '14:00',
    organizerId: 1, organizerName: 'Gospodarstwo Testowe',
    coverUrl: null, hidden: 0, attendeeCount: 0, ...over,
  }) as EventDbRow;

describe('mapEventRow', () => {
  it('składa startsAt/endsAt i przenosi coverUrl', () => {
    const e = mapEventRow(row({ coverUrl: '/upload/1/a.webp' }));
    expect(e.startsAt).toBe('2026-09-10T10:00:00');
    expect(e.endsAt).toBe('2026-09-10T14:00:00');
    expect(e.coverUrl).toBe('/upload/1/a.webp');
    expect(e.hidden).toBe(false);
  });

  it('mapuje hidden=1 → true, brak time_to → endsAt null, brak time_from → 00:00', () => {
    const e = mapEventRow(row({ hidden: 1, timeFrom: null, timeTo: null }));
    expect(e.hidden).toBe(true);
    expect(e.startsAt).toBe('2026-09-10T00:00:00');
    expect(e.endsAt).toBeNull();
  });
});
