import { describe, expect, it } from 'vitest';
import { createEventSchema } from '../schemas';

const base = {
  name: 'Dzień otwarty',
  description: '<p>Zapraszamy na dzień otwarty.</p>',
  photos: ['/upload/1/3f7c2b1e-9a4d-4c2e-8b1a-2d6e5f4c3b2a.webp'],
  date: '2026-09-10',
  timeFrom: '10:00',
  timeTo: '14:00',
  scheduleMode: 'timed' as const,
  schedule: [] as { time: string; text: string }[],
};

describe('createEventSchema', () => {
  it('akceptuje poprawne wydarzenie i normalizuje pustą godzinę „do" do null', () => {
    const r = createEventSchema.safeParse({ ...base, timeTo: '' });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.timeFrom).toBe('10:00');
      expect(r.data.timeTo).toBeNull();
      expect(r.data.schedule).toEqual([]);
    }
  });

  it('wymaga opisu, zdjęcia i godziny rozpoczęcia', () => {
    expect(createEventSchema.safeParse({ ...base, description: '<p></p>' }).success).toBe(false);
    expect(createEventSchema.safeParse({ ...base, description: null }).success).toBe(false);
    expect(createEventSchema.safeParse({ ...base, photos: [] }).success).toBe(false);
    expect(createEventSchema.safeParse({ ...base, timeFrom: '' }).success).toBe(false);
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
