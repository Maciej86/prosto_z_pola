import { describe, it, expect } from 'vitest';
import { adminMessageBodySchema } from '../schemas';

describe('adminMessageBodySchema', () => {
  it('przyjmuje poprawną treść', () => {
    const r = adminMessageBodySchema.safeParse({ body: 'Dzień dobry' });
    expect(r.success).toBe(true);
  });
  it('odrzuca pustą treść po trim', () => {
    const r = adminMessageBodySchema.safeParse({ body: '   ' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe('api.validation.message.required');
  });
  it('odrzuca treść > 500 znaków', () => {
    const r = adminMessageBodySchema.safeParse({ body: 'x'.repeat(501) });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe('api.validation.message.max');
  });
});
