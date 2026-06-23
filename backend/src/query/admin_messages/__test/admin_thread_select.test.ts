import { describe, it, expect } from 'vitest';
import { mapAdminMessageRows, type AdminMessageDbRow } from '../admin_thread_select';

const row = (over: Partial<AdminMessageDbRow>): AdminMessageDbRow => ({
  id: 1, fromAdmin: 1, senderAdminId: 7, senderAdminName: 'Admin Ola',
  body: 'hej', createdAt: '2026-06-23T10:00:00Z', ...over,
} as AdminMessageDbRow);

const noTitles = new Map<number, string>();

describe('mapAdminMessageRows', () => {
  it('mapuje fromAdmin na boolean i ISO datę', () => {
    const [m] = mapAdminMessageRows([row({})], true, noTitles);
    expect(m.fromAdmin).toBe(true);
    expect(m.createdAt).toBe(new Date('2026-06-23T10:00:00Z').toISOString());
  });
  it('strona admina: dołącza senderAdminName', () => {
    const [m] = mapAdminMessageRows([row({})], true, noTitles);
    expect(m.senderAdminName).toBe('Admin Ola');
  });
  it('strona użytkownika: NIE ujawnia nicku admina', () => {
    const [m] = mapAdminMessageRows([row({})], false, noTitles);
    expect(m.senderAdminName).toBe(null);
  });
  it('rozwiązuje wzmianki ofert z body przez mapę tytułów', () => {
    const [m] = mapAdminMessageRows(
      [row({ body: 'Zobacz [[offer:5]]' })],
      true,
      new Map([[5, 'Jabłka']]),
    );
    expect(m.mentions).toEqual([{ id: 5, title: 'Jabłka' }]);
  });
  it('bez wzmianek → pusta lista mentions', () => {
    const [m] = mapAdminMessageRows([row({ body: 'zwykły tekst' })], true, noTitles);
    expect(m.mentions).toEqual([]);
  });
});
