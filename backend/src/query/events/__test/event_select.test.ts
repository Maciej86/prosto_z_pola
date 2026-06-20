import { describe, expect, it } from 'vitest';
import {
  mapEventRow,
  eventStatusesWhere,
  eventSortKeyCursorWhere,
  type EventDbRow,
} from '../event_select';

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

describe('eventStatusesWhere', () => {
  it('pusty zestaw = brak filtra', () => {
    expect(eventStatusesWhere([])).toBe('');
  });

  it('pełny zestaw (3 statusy) = brak filtra', () => {
    expect(eventStatusesWhere(['ongoing', 'upcoming', 'ended'])).toBe('');
  });

  it('pojedynczy status → jeden warunek w nawiasie', () => {
    const sql = eventStatusesWhere(['ended']);
    expect(sql.startsWith(' AND (')).toBe(true);
    expect(sql).toContain('NOW() >');
    expect(sql).not.toContain(' OR ');
  });

  it('dwa statusy → warunki połączone OR', () => {
    const sql = eventStatusesWhere(['ongoing', 'upcoming']);
    expect(sql).toContain(' OR ');
    expect(sql.startsWith(' AND (')).toBe(true);
  });
});

describe('eventSortKeyCursorWhere', () => {
  it('brak kursora = pusto', () => {
    expect(eventSortKeyCursorWhere(null)).toEqual({ sql: '', params: {} });
  });

  it('kursor → warunek keyset z parametrami cv/cid', () => {
    const r = eventSortKeyCursorWhere({ value: '2026-09-10', id: 7 });
    expect(r.sql).toContain(':cv');
    expect(r.sql).toContain(':cid');
    expect(r.params).toEqual({ cv: '2026-09-10', cid: 7 });
  });
});
