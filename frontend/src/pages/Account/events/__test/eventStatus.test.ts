import { describe, expect, it } from 'vitest';
import { eventStatus } from '../eventStatus';

const now = new Date('2026-06-20T12:00:00');

describe('eventStatus', () => {
  it('nadchodzące — start w przyszłości', () => {
    expect(eventStatus('2026-06-25T10:00:00', '2026-06-25T14:00:00', now)).toBe('upcoming');
  });

  it('trwające — teraz między startem a końcem', () => {
    expect(eventStatus('2026-06-20T10:00:00', '2026-06-20T14:00:00', now)).toBe('ongoing');
  });

  it('zakończone — po godzinie końca', () => {
    expect(eventStatus('2026-06-19T10:00:00', '2026-06-19T14:00:00', now)).toBe('ended');
  });

  it('bez końca — trwa przez cały dzień zdarzenia', () => {
    expect(eventStatus('2026-06-20T00:00:00', null, now)).toBe('ongoing');
  });

  it('bez końca — zakończone po dniu zdarzenia', () => {
    expect(eventStatus('2026-06-19T00:00:00', null, now)).toBe('ended');
  });

  it('bez końca — nadchodzące przed dniem zdarzenia', () => {
    expect(eventStatus('2026-06-25T00:00:00', null, now)).toBe('upcoming');
  });
});
