import { describe, expect, it } from 'vitest';
import { createEventSchema } from '../schemas';

const base = {
  name: 'Dzień otwarty',
  description: null,
  photos: [],
  date: '2026-09-10',
  timeFrom: '10:00',
  timeTo: '14:00',
  scheduleMode: 'timed' as const,
  schedule: [] as { time: string; text: string }[],
};

describe('createEventSchema', () => {
  it('akceptuje poprawne wydarzenie i normalizuje puste czasy do null', () => {
    const r = createEventSchema.safeParse({ ...base, timeFrom: '', timeTo: '' });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.timeFrom).toBeNull();
      expect(r.data.timeTo).toBeNull();
      expect(r.data.schedule).toEqual([]);
    }
  });

  it('odsiewa puste wiersze harmonogramu (godzina bez treści)', () => {
    const r = createEventSchema.safeParse({
      ...base,
      schedule: [
        { time: '10:00', text: 'Otwarcie' },
        { time: '11:00', text: '   ' }, // pusty tekst → odsiać mimo godziny
        { time: '', text: '' }, // pusty → odsiać
      ],
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.schedule).toEqual([{ time: '10:00', text: 'Otwarcie' }]);
    }
  });

  it('w trybie loose zeruje godziny zachowanych pozycji', () => {
    const r = createEventSchema.safeParse({
      ...base,
      scheduleMode: 'loose',
      schedule: [{ time: '10:00', text: 'Dmuchańce' }],
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.schedule).toEqual([{ time: '', text: 'Dmuchańce' }]);
  });

  it('odrzuca timeTo <= timeFrom', () => {
    const r = createEventSchema.safeParse({ ...base, timeFrom: '14:00', timeTo: '10:00' });
    expect(r.success).toBe(false);
  });

  it('odrzuca więcej niż 10 niepustych pozycji', () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ time: '', text: `poz ${i}` }));
    const r = createEventSchema.safeParse({ ...base, scheduleMode: 'loose', schedule: many });
    expect(r.success).toBe(false);
  });

  it('odrzuca za krótką nazwę i niepoprawną datę kalendarzową', () => {
    expect(createEventSchema.safeParse({ ...base, name: 'x' }).success).toBe(false);
    expect(createEventSchema.safeParse({ ...base, date: '2026-02-31' }).success).toBe(false);
  });
});
